/** Construct canonical window invocations independently of function binding. */
import {
  AggregateFunction_AggregationInvocation,
  AggregationPhase,
  ExpressionSchema,
  Expression_WindowFunctionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create, type MessageInitShape } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';
import { rowsFrame } from '../postgresWindowFrame.js';

import { sourceError } from './context.js';
import type { WindowBinding } from './windowBindings.js';

export function movingWindowExpression(
  window: WindowBinding,
  invocation: WindowInvocation,
  call: PostgresAstNode
): Expression {
  if (window.start === undefined || window.sorts.length === 0)
    return sourceError(
      'unsupported_sql',
      'Window aggregates require ORDER BY and an explicit ROWS frame.',
      call
    );
  return sourceWindowExpression(window, { ...invocation, ...rowsFrame(window.start) });
}
export type WindowInvocation = Omit<
  MessageInitShape<typeof Expression_WindowFunctionSchema>,
  '$typeName' | 'partitions' | 'sorts' | 'phase' | 'invocation'
>;

export function sourceWindowExpression(
  window: WindowBinding,
  invocation: WindowInvocation
): Expression {
  return create(ExpressionSchema, {
    rexType: {
      case: 'windowFunction',
      value: {
        ...invocation,
        phase: AggregationPhase.INITIAL_TO_RESULT,
        invocation: AggregateFunction_AggregationInvocation.ALL,
        partitions: [...window.partitions],
        sorts: [...window.sorts],
      },
    },
  });
}
