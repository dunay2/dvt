/** Distinguish ordered ROWS, whole partitions and PostgreSQL peer-aware defaults. */
import {
  Expression_WindowFunction_BoundsType,
  type Expression_Literal,
  type Expression_WindowFunction,
  type Expression_WindowFunction_Bound,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

export const currentRowBound = { kind: { case: 'currentRow', value: {} } } as const;
export const unboundedRowBound = { kind: { case: 'unbounded', value: {} } } as const;
export type RowsFrameStart = number | 'unbounded';

/** RANGE from the start of the partition through the current peer group. */
export const postgresDefaultWindowBounds = {
  boundsType: Expression_WindowFunction_BoundsType.RANGE,
  upperBound: currentRowBound,
} as const;

export const fullPartitionBounds = {
  boundsType: Expression_WindowFunction_BoundsType.ROWS,
  lowerBound: unboundedRowBound,
  upperBound: unboundedRowBound,
} as const;

function coversPartition(fn: Expression_WindowFunction): boolean {
  return [
    fn.boundsType === fullPartitionBounds.boundsType,
    fn.lowerBound?.kind.case === 'unbounded',
    fn.upperBound?.kind.case === 'unbounded',
  ].every(Boolean);
}
export function isAggregateFrame(fn: Expression_WindowFunction): boolean {
  if (fn.sorts.length === 0) return coversPartition(fn);
  if (fn.boundsType === postgresDefaultWindowBounds.boundsType) {
    return fn.lowerBound == null && fn.upperBound?.kind.case === 'currentRow';
  }
  return readRowsFrame(fn) !== undefined;
}

export function readRowsFrame(fn: Expression_WindowFunction): RowsFrameStart | undefined {
  if (fn.boundsType !== Expression_WindowFunction_BoundsType.ROWS) return undefined;
  if (fn.upperBound?.kind.case !== 'currentRow' || fn.sorts.length === 0) return undefined;
  return fn.lowerBound == null ? 'unbounded' : readLowerBound(fn.lowerBound);
}

function readLowerBound(bound: Expression_WindowFunction_Bound): RowsFrameStart | undefined {
  switch (bound.kind.case) {
    case 'unbounded':
      return 'unbounded';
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
  return undefined;
}
