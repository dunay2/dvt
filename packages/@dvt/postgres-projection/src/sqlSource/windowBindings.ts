/** Resolve ordered frame bounds and SELECT-local named windows in the same scope. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';
import {
  currentRows,
  currentRowsToCurrent,
  defaultWindowFrame,
  precedingRows,
  precedingRowsToCurrent,
  unboundedRows,
  unboundedRowsToCurrent,
} from '../postgresWindowFrame.js';
import { postgresComparableType } from '../relationalSql/scalarArguments.js';
import type { RowsFrameStart } from '../substrait-profile/windowFrame.js';

import {
  sourceError,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlNameScope,
} from './context.js';
import { sourceSortField } from './ordering.js';
import { resolveSourceOrdinal, sourceFieldExpression } from './references.js';
import { readLiteral } from './scalarLiteral.js';
export type WindowBinding = Readonly<{
  partitions: readonly Expression[];
  sorts: readonly ReturnType<typeof sourceSortField>[];
  start?: RowsFrameStart;
}>;
export type WindowScope = Readonly<{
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

export function resolveWindow(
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
