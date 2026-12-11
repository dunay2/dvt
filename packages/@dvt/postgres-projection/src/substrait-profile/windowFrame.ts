/** Admit canonical, fixed-width ordered ROWS frames for moving aggregates. */
import {
  Expression_WindowFunction_BoundsType,
  type Expression_Literal,
  type Expression_WindowFunction,
  type Expression_WindowFunction_Bound,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

export const currentRowBound = { kind: { case: 'currentRow', value: {} } } as const;

/** RANGE from the start of the partition through the current peer group. */
export const postgresDefaultWindowBounds = {
  boundsType: Expression_WindowFunction_BoundsType.RANGE,
  upperBound: currentRowBound,
} as const;

export function readFixedRowsFrame(fn: Expression_WindowFunction): number | undefined {
  if (fn.boundsType !== Expression_WindowFunction_BoundsType.ROWS) return undefined;
  if (fn.upperBound?.kind.case !== 'currentRow' || fn.sorts.length === 0) return undefined;
  return readPrecedingOffset(fn.lowerBound);
}

function readPrecedingOffset(
  bound: Expression_WindowFunction_Bound | undefined
): number | undefined {
  switch (bound?.kind.case) {
    case 'currentRow':
      return 0;
    case 'preceding': {
      const offset = bound.kind.value.offsetExpr?.rexType;
      return offset?.case === 'literal' ? readLiteralOffset(offset.value) : undefined;
    }
    default:
      return undefined;
  }
}

function readLiteralOffset(offset: Expression_Literal): number | undefined {
  const { literalType, nullable, typeVariationReference } = offset;
  if (nullable || typeVariationReference !== 0) return undefined;
  if (literalType.case !== 'i64') return undefined;
  const value = literalType.value;
  if (value > 0n && value <= 2147483647n) return Number(value);
}
