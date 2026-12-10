import {
  AggregateFunction_AggregationInvocation,
  AggregationPhase,
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';
import { sourceFieldType } from '../postgresInputType.js';
import { lagResultType } from '../postgresWindowTypes.js';
import { postgresComparableType } from '../relationalSql/scalarArguments.js';
import type { FunctionIdentity } from '../substrait-profile/functionReference.js';
import { lagProfile } from '../substrait-profile/lag.js';
import { rankingWindowProfiles, rowNumberProfile } from '../substrait-profile/rowNumber.js';

import {
  sourceError,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlNameScope,
} from './context.js';
import { ensureSourceFunction } from './functionBindings.js';
import { sourceSortField } from './ordering.js';
import { resolveSourceOrdinal, sourceFieldExpression, sqlIdentifier } from './references.js';

type WindowBinding = Readonly<{
  partitions: readonly Expression[];
  sorts: readonly ReturnType<typeof sourceSortField>[];
}>;
type WindowScope = Readonly<{
  state: SqlCompilationState;
  names: SqlNameScope;
}>;

// PostgreSQL 16 raw parser encoding for RANGE UNBOUNDED PRECEDING TO CURRENT ROW.
const defaultFrameOptions = 1058;
const windowFields = new Set([
  'name',
  'partitionClause',
  'orderClause',
  'frameOptions',
  'location',
]);

function assertDefaultWindow(node: PostgresAstNode): void {
  if (Object.keys(node).some((key) => !windowFields.has(key)))
    sourceError(
      'unsupported_sql',
      'Window inheritance and explicit frames are outside the source profile.',
      node
    );
  if (node['frameOptions'] !== defaultFrameOptions)
    sourceError('unsupported_sql', 'This window requires the default frame.', node);
}

function bindFrame({ state, names }: WindowScope, node: PostgresAstNode): WindowBinding {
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
  return { partitions, sorts };
}

export function bindNamedWindows(
  scope: WindowScope,
  clause: unknown
): ReadonlyMap<string, WindowBinding> {
  const windows = new Map<string, WindowBinding>();
  for (const item of sqlList(clause)) {
    const node = sqlObject(sqlObject(item)['WindowDef']);
    assertDefaultWindow(node);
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
  assertDefaultWindow(node);
  const name = node['name'];
  if (typeof name !== 'string') return bindFrame(scope, node);
  const named = windows.get(name);
  if (named == null)
    return sourceError('unknown_column', `Window ${name} is outside the SELECT.`, node);
  return named;
}

const callFields = new Set(['funcname', 'over', 'funcformat', 'location']);
const lagCallFields = new Set([...callFields, 'args']);
const { identity } = rowNumberProfile;

function builtinWindowName(call: PostgresAstNode): string | undefined {
  const names = sqlList(call['funcname']).map(sqlIdentifier);
  if (names.length === 2 && names[0] === 'pg_catalog') return names[1];
  return names.length === 1 ? names[0] : undefined;
}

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
  const name = builtinWindowName(call);
  if (name === lagProfile.identity.name) {
    const window = resolveWindow(scope, sqlObject(call['over']), windows);
    return { name, expression: bindLag(scope, call, window) };
  }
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
  const window = resolveWindow(scope, sqlObject(call['over']), windows);
  return {
    name: profile.identity.name,
    expression: sourceRanking(scope.state.plan, window, profile.identity),
  };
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
  return create(ExpressionSchema, {
    rexType: {
      case: 'windowFunction',
      value: {
        functionReference: ensureSourceFunction(plan, fn),
        outputType,
        ...(argument == null
          ? {}
          : { arguments: [{ argType: { case: 'value', value: argument } }] }),
        phase: AggregationPhase.INITIAL_TO_RESULT,
        invocation: AggregateFunction_AggregationInvocation.ALL,
        partitions: [...window.partitions],
        sorts: [...window.sorts],
      },
    },
  });
}
