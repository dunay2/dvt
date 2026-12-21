/** Bind named and inline SQL window calls to the current model input. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';
import { sourceFieldType } from '../postgresInputType.js';
import { lagResultType } from '../postgresWindowTypes.js';
import { countProfile } from '../substrait-profile/count.js';
import type { FunctionIdentity } from '../substrait-profile/functionReference.js';
import { lagProfile } from '../substrait-profile/lag.js';
import { rankingWindowProfiles, rowNumberProfile } from '../substrait-profile/rowNumber.js';
import { postgresDefaultWindowBounds } from '../substrait-profile/windowFrame.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import { builtinSqlCallName, ensureSourceFunction } from './functionBindings.js';
import { resolveSourceOrdinal, sourceFieldExpression } from './references.js';
import { bindRoundedTarget } from './roundedTargets.js';
import { sourceDecimalSum } from './sourceDecimalSum.js';
import { resolveWindow, type WindowScope, type WindowBinding } from './windowBindings.js';
import {
  movingWindowExpression,
  sourceWindowExpression,
  type WindowInvocation,
} from './windowInvocation.js';

const callFields = new Set(['funcname', 'over', 'funcformat', 'location']);
const lagCallFields = new Set([...callFields, 'args']);
const countCallFields = new Set([...callFields, 'agg_star']);
const { identity } = rowNumberProfile;

function isRowNumber(name: string | undefined): boolean {
  return name === identity.name;
}

function bindLag(
  { state, names }: WindowScope,
  call: PostgresAstNode,
  window: WindowBinding
): Expression {
  const args = sqlList(call['args']);
  if (Object.keys(call).some((key) => !lagCallFields.has(key)) || args.length !== 1)
    return sourceError('unsupported_sql', 'LAG requires one field and no modifiers.', call);
  const field = sqlObject(args[0]);
  const ordinal = resolveSourceOrdinal(state, names, field);
  const outputType = lagResultType(names.schema[ordinal]!.type);
  if (outputType == null) return sourceError('unknown_type', 'LAG requires a typed field.', field);
  return sourceWindow(state.plan, window, {
    fn: lagProfile.identity,
    outputType,
    argument: sourceFieldExpression(ordinal),
  });
}

export function bindWindowTarget(
  scope: WindowScope,
  target: PostgresAstNode,
  windows: ReadonlyMap<string, WindowBinding>
): Readonly<{ name: string; expression: Expression }> | null {
  if (target['FuncCall'] == null) return null;
  const call = sqlObject(target['FuncCall']);
  const name = builtinSqlCallName(call);
  if (name === 'round') return { name, expression: bindRoundedTarget(scope, call, windows) };
  if (call['over'] == null) return null;
  const window = resolveWindow(scope, sqlObject(call['over']), windows);
  if (name === 'count' || name === 'sum')
    return { name, expression: bindMovingAggregate(scope, call, window, name) };
  return bindAnalyticWindow(scope, call, window, name);
}

function bindAnalyticWindow(
  scope: WindowScope,
  call: PostgresAstNode,
  window: WindowBinding,
  name: string | undefined
): Readonly<{ name: string; expression: Expression }> {
  if (window.start !== undefined)
    return sourceError('unsupported_sql', 'This window function requires the default frame.', call);
  if (name === lagProfile.identity.name) return { name, expression: bindLag(scope, call, window) };
  const profile = isRowNumber(name)
    ? rowNumberProfile
    : rankingWindowProfiles.find((entry) => entry.identity.name === name);
  if (profile == null)
    return sourceError(
      'unsupported_sql',
      'Window function is outside the admitted source profile.',
      call
    );
  if (Object.keys(call).some((key) => !callFields.has(key)))
    return sourceError(
      'unsupported_sql',
      'This window function takes no arguments or modifiers.',
      call
    );
  return {
    name: profile.identity.name,
    expression: sourceRanking(scope.state.plan, window, profile.identity),
  };
}

function bindMovingAggregate(
  scope: WindowScope,
  call: PostgresAstNode,
  window: WindowBinding,
  name: 'count' | 'sum'
): Expression {
  const invocation =
    name === 'count' ? bindWindowCount(scope.state.plan, call) : bindWindowSum(scope, call);
  return movingWindowExpression(window, invocation, call);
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

export function sourceRowNumber(plan: Plan, window: WindowBinding): Expression {
  return sourceRanking(plan, window, identity);
}

function sourceRanking(plan: Plan, window: WindowBinding, fn: FunctionIdentity): Expression {
  return sourceWindow(plan, window, { fn, outputType: sourceFieldType('i64', true) });
}

function sourceWindow(
  plan: Plan,
  window: WindowBinding,
  {
    fn,
    outputType,
    argument,
  }: Readonly<{
    fn: FunctionIdentity;
    outputType: Type;
    argument?: Expression;
  }>
): Expression {
  return sourceWindowExpression(window, {
    ...postgresDefaultWindowBounds,
    functionReference: ensureSourceFunction(plan, fn),
    outputType,
    ...(argument == null ? {} : { arguments: [{ argType: { case: 'value', value: argument } }] }),
  });
}
