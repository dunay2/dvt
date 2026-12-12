/** Translate ordered PostgreSQL ROWS bounds to the pinned Substrait representation. */
import {
  Expression_WindowFunction_BoundSchema,
  Expression_WindowFunction_BoundsType,
  type Expression_WindowFunction,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';

import type { PostgresAstNode } from './postgresAst.js';
import {
  currentRowBound,
  unboundedRowBound,
  type RowsFrameStart,
} from './substrait-profile/windowFrame.js';

// PostgreSQL 16 WindowDef frame options from nodes/parsenodes.h.
export const defaultWindowFrame = 1058;
export const precedingRowsToCurrent = 3093;
export const precedingRows = 3077;
export const currentRowsToCurrent = 1557;
export const currentRows = 1541;
export const unboundedRowsToCurrent = 1077;
export const unboundedRows = 1061;

function precedingBound(offset: number): NonNullable<Expression_WindowFunction['lowerBound']> {
  const rows = BigInt(offset);
  return create(Expression_WindowFunction_BoundSchema, {
    kind: {
      case: 'preceding',
      value: {
        // The pinned spec requires both fields when the legacy offset is exact.
        offset: rows,
        offsetExpr: {
          rexType: { case: 'literal', value: { literalType: { case: 'i64', value: rows } } },
        },
      },
    },
  });
}

export function rowsFrame(
  start: RowsFrameStart
): Pick<Expression_WindowFunction, 'boundsType' | 'lowerBound' | 'upperBound'> {
  return {
    boundsType: Expression_WindowFunction_BoundsType.ROWS,
    lowerBound: rowsLowerBound(start),
    upperBound: create(Expression_WindowFunction_BoundSchema, currentRowBound),
  };
}

function rowsLowerBound(
  start: RowsFrameStart
): NonNullable<Expression_WindowFunction['lowerBound']> {
  if (start === 'unbounded')
    return create(Expression_WindowFunction_BoundSchema, unboundedRowBound);
  if (start === 0) return create(Expression_WindowFunction_BoundSchema, currentRowBound);
  return precedingBound(start);
}

export function pgRowsFrame(start: RowsFrameStart): PostgresAstNode {
  if (start === 'unbounded') return { frameOptions: unboundedRowsToCurrent };
  if (start === 0) return { frameOptions: currentRowsToCurrent };
  return {
    frameOptions: precedingRowsToCurrent,
    startOffset: { A_Const: { ival: { ival: start } } },
  };
}
