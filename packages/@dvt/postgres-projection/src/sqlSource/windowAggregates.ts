/** Bind COUNT(*) and decimal SUM once for direct targets and guarded divisors. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';
import { sourceFieldType } from '../postgresInputType.js';
import { countProfile } from '../substrait-profile/count.js';
import {
  fullPartitionBounds,
  postgresDefaultWindowBounds,
} from '../substrait-profile/windowFrame.js';

import { sourceError } from './context.js';
import { ensureSourceFunction } from './functionBindings.js';
import { sourceDecimalSum } from './sourceDecimalSum.js';
import type { WindowScope, WindowBinding } from './windowBindings.js';
import {
  movingWindowExpression,
  sourceWindowExpression,
  type WindowInvocation,
} from './windowInvocation.js';

const countCallFields = new Set(['funcname', 'over', 'funcformat', 'location', 'agg_star']);
export function bindMovingAggregate(
  scope: WindowScope,
  call: PostgresAstNode,
  window: WindowBinding,
  name: 'count' | 'sum'
): Expression {
  const invocation =
    name === 'count' ? bindWindowCount(scope.state.plan, call) : bindWindowSum(scope, call);
  if (window.start !== undefined) return movingWindowExpression(window, invocation, call);
  const bounds = window.sorts.length === 0 ? fullPartitionBounds : postgresDefaultWindowBounds;
  return sourceWindowExpression(window, { ...invocation, ...bounds });
}
function bindWindowCount(plan: Plan, call: PostgresAstNode): WindowInvocation {
  if (call['agg_star'] !== true || Object.keys(call).some((key) => !countCallFields.has(key)))
    return sourceError('unsupported_sql', 'Moving COUNT requires COUNT(*).', call);
  return {
    functionReference: ensureSourceFunction(plan, countProfile.identity),
    outputType: sourceFieldType('i64', false),
  };
}

function bindWindowSum({ state, names }: WindowScope, call: PostgresAstNode): WindowInvocation {
  const { over: _over, ...aggregateCall } = call;
  const {
    functionReference,
    outputType,
    arguments: args,
    options,
  } = sourceDecimalSum({ state, scope: names }, aggregateCall);
  return { functionReference, outputType, arguments: args, options };
}
