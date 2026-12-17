import {
  AggregateFunction_AggregationInvocation,
  AggregationPhase,
  ExpressionSchema,
  Expression_WindowFunctionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create, type MessageInitShape } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';
import { isWindowDecimalSumOperand } from '../postgresDecimal.js';
import { sourceFieldType } from '../postgresInputType.js';
import {
  currentRows,
  currentRowsToCurrent,
  defaultWindowFrame,
  precedingRows,
  precedingRowsToCurrent,
  rowsFrame,
  unboundedRows,
  unboundedRowsToCurrent,
} from '../postgresWindowFrame.js';
import { lagResultType } from '../postgresWindowTypes.js';
import { postgresComparableType } from '../relationalSql/scalarArguments.js';
import { countProfile } from '../substrait-profile/count.js';
import type { FunctionIdentity } from '../substrait-profile/functionReference.js';
import { lagProfile } from '../substrait-profile/lag.js';
import { rankingWindowProfiles, rowNumberProfile } from '../substrait-profile/rowNumber.js';
import {
  postgresDefaultWindowBounds,
  type RowsFrameStart,
} from '../substrait-profile/windowFrame.js';

import {
  sourceError,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlNameScope,
} from './context.js';
import { builtinSqlCallName, ensureSourceFunction } from './functionBindings.js';
import { sourceSortField } from './ordering.js';
import { resolveSourceOrdinal, sourceFieldExpression } from './references.js';
import { readLiteral } from './scalarLiteral.js';
import { sourceDecimalSum } from './sourceDecimalSum.js';

type WindowBinding = Readonly<{
  partitions: readonly Expression[];
  sorts: readonly ReturnType<typeof sourceSortField>[];
  start?: RowsFrameStart;
}>;
type WindowScope = Readonly<{
  state: SqlCompilationState;
  names: SqlNameScope;
}>;

const windowFields = new Set([
  'name',
  'partitionClause',
  'orderClause',
  'frameOptions',
  'location',
]);
const offsetFrameOptions: readonly unknown[] = [precedingRowsToCurrent, precedingRows];
const frameStartsWithoutOffset = new Map<unknown, RowsFrameStart | undefined>([
  [defaultWindowFrame, undefined],
  [currentRowsToCurrent, 0],
  [currentRows, 0],
  [unboundedRowsToCurrent, 'unbounded'],
  [unboundedRows, 'unbounded'],
]);

function readFrameStart(node: PostgresAstNode): RowsFrameStart | undefined {
  const attributes = Object.keys(node).filter((key) => !windowFields.has(key));
  const options = node['frameOptions'];
  if (attributes.length === 0 && frameStartsWithoutOffset.has(options))
    return frameStartsWithoutOffset.get(options);
  if (!offsetFrameOptions.includes(options))
    return sourceError(
      'unsupported_sql',
      'Use an admitted ROWS frame ending at CURRENT ROW.',
      node
    );
  if (attributes.length !== 1 || attributes[0] !== 'startOffset')
    return sourceError(
      'unsupported_sql',
      'Window inheritance is outside the source profile.',
      node
    );
  return readRowsCount(sqlObject(node['startOffset']));
}

function readRowsCount(node: PostgresAstNode): number {
  const offset = readLiteral(node);
  if (offset.case !== 'i32' || offset.value < 0)
    return sourceError(
      'unsupported_sql',
      'A ROWS offset must be a nonnegative int4 literal.',
      node
    );
  return offset.value;
}

function bindFrame({ state, names }: WindowScope, node: PostgresAstNode): WindowBinding {
  const start = readFrameStart(node);
  const resolve = (field: PostgresAstNode): number => resolveSourceOrdinal(state, names, field);
  const partitions = sqlList(node['partitionClause']).map((part) => {
    const field = sqlObject(part);
    const ordinal = resolve(field);
    if (postgresComparableType(names.schema[ordinal]!.type) == null)
      sourceError('unknown_type', 'PARTITION BY requires an admitted canonical type.', field);
    return sourceFieldExpression(ordinal);
  });
  const sorts = sqlList(node['orderClause']).map((sort) =>
    sourceSortField(names, sqlObject(sqlObject(sort)['SortBy']), resolve)
  );
  return { partitions, sorts, ...(start === undefined ? {} : { start }) };
}

export function bindNamedWindows(
  scope: WindowScope,
  clause: unknown
): ReadonlyMap<string, WindowBinding> {
  const windows = new Map<string, WindowBinding>();
  for (const item of sqlList(clause)) {
    const node = sqlObject(sqlObject(item)['WindowDef']);
    const name = node['name'];
    if (typeof name !== 'string' || windows.has(name))
      sourceError('ambiguous_reference', 'Window names must be unique in the SELECT.', node);
    windows.set(name, bindFrame(scope, node));
  }
  return windows;
}

function resolveWindow(
  scope: WindowScope,
  node: PostgresAstNode,
  windows: ReadonlyMap<string, WindowBinding>
): WindowBinding {
  const name = node['name'];
  if (typeof name !== 'string') return bindFrame(scope, node);
  if (readFrameStart(node) !== undefined)
    return sourceError(
      'unsupported_sql',
      'A named window requires its local SELECT definition.',
      node
    );
  const named = windows.get(name);
  if (named == null)
    return sourceError('unknown_column', `Window ${name} is outside the SELECT.`, node);
  return named;
}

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
  if (call['over'] == null) return null;
  const name = builtinSqlCallName(call);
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
  if (window.start === undefined || window.sorts.length === 0)
    return sourceError(
      'unsupported_sql',
      'Window aggregates require ORDER BY and an explicit ROWS frame.',
      call
    );
  return sourceWindowExpression(window, {
    ...(name === 'count' ? bindWindowCount(scope.state.plan, call) : bindWindowSum(scope, call)),
    ...rowsFrame(window.start),
  });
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
  } = sourceDecimalSum({ state, scope: names }, aggregateCall, isWindowDecimalSumOperand);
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

type WindowInvocation = Omit<
  MessageInitShape<typeof Expression_WindowFunctionSchema>,
  '$typeName' | 'partitions' | 'sorts' | 'phase' | 'invocation'
>;

function sourceWindowExpression(window: WindowBinding, invocation: WindowInvocation): Expression {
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
