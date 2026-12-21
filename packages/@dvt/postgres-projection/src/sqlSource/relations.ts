/** Bind FROM and JOIN syntax to prepared input occurrences. */
import { JoinRel_JoinType } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';

import {
  sourceBudget,
  sourceError,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { readSharedSource } from './cteBindings.js';
import { combineSqlSources, type SourceJoin } from './joins.js';
import { bindLateralSource } from './lateral.js';
import { sourceAlias } from './references.js';
import { bindSourceRange } from './sourceBinding.js';

type SelectSource = (node: PostgresAstNode, depth: number, columns?: readonly string[]) => SqlScope;
const joinTypes: Readonly<Record<string, JoinRel_JoinType>> = {
  JOIN_INNER: JoinRel_JoinType.INNER,
  JOIN_LEFT: JoinRel_JoinType.LEFT,
  JOIN_RIGHT: JoinRel_JoinType.RIGHT,
  JOIN_FULL: JoinRel_JoinType.OUTER,
};

function sourceJoinType(join: PostgresAstNode | undefined): JoinRel_JoinType | null {
  if (join == null) return null;
  const kind = join['jointype'];
  const type = typeof kind === 'string' ? joinTypes[kind] : undefined;
  if (type != null) {
    if (join['quals'] != null) return type;
    if (type === JoinRel_JoinType.INNER) return null;
  }
  return sourceError(
    'unsupported_sql',
    'This JOIN requires an admitted type and explicit ON.',
    join
  );
}

/** Both comma lists and explicit joins bind each new item against the preceding scope. */
export function appendSourceItem(
  state: SqlCompilationState,
  left: SqlScope,
  node: PostgresAstNode,
  {
    bind,
    join,
  }: Readonly<{
    bind: (source: PostgresAstNode) => SqlScope;
    join?: SourceJoin | undefined;
  }>
): SqlScope {
  const range = node['RangeSubselect'];
  if (range != null && sqlObject(range)['lateral'] === true) {
    sourceBudget(state);
    return bindLateralSource(state, { left, range: sqlObject(range), bind, join });
  }
  return combineSqlSources(state, left, bind(node), join);
}

function sourceRange(state: SqlCompilationState, range: PostgresAstNode): SqlScope {
  if (range['inh'] === false)
    return sourceError(
      'unsupported_sql',
      'ONLY is outside the prepared-input source profile.',
      range
    );
  return bindSourceRange(state, range);
}

function assertDirectJoin(join: PostgresAstNode): void {
  if (join['isNatural'] !== true && sqlList(join['usingClause']).length === 0) {
    if (join['join_using_alias'] == null && join['alias'] == null) return;
  }
  sourceError(
    'unsupported_sql',
    'NATURAL, USING and aliased JOINs are outside the source profile.',
    join
  );
}

function sourceSubquery(subquery: PostgresAstNode, select: SelectSource, depth: number): SqlScope {
  if (subquery['lateral'] === true)
    return sourceError(
      'unsupported_sql',
      'A lateral SELECT requires a preceding input in this scope.',
      subquery
    );
  const scope = select(sqlObject(subquery['subquery']), depth);
  const qualifier = sourceAlias(subquery['alias']);
  return {
    ...scope,
    bindings: scope.entry.fields.map((field) => ({
      name: field.displayName!,
      qualifier,
      ordinal: field.outputOrdinal,
    })),
  };
}

export function sourceFromSyntax(
  state: SqlCompilationState,
  node: PostgresAstNode,
  select: SelectSource,
  depth: number
): SqlScope {
  sourceBudget(state);
  if (depth > 64)
    return sourceError('unsupported_sql', 'Query nesting exceeds the source profile.', node);
  if (node['RangeVar'] != null)
    return (
      readSharedSource(state, node, (query, columns) => select(query, depth + 1, columns)) ??
      sourceRange(state, sqlObject(node['RangeVar']))
    );
  if (node['JoinExpr'] != null) {
    const join = sqlObject(node['JoinExpr']);
    assertDirectJoin(join);
    const type = sourceJoinType(join);
    const bind = (item: PostgresAstNode): SqlScope =>
      sourceFromSyntax(state, item, select, depth + 1);
    return appendSourceItem(state, bind(sqlObject(join['larg'])), sqlObject(join['rarg']), {
      bind,
      join: type == null ? undefined : { type, predicate: sqlObject(join['quals']) },
    });
  }
  if (node['RangeSubselect'] != null)
    return sourceSubquery(sqlObject(node['RangeSubselect']), select, depth + 1);
  return sourceError(
    'unsupported_sql',
    'FROM requires a prepared input, admitted JOIN or supported SELECT.',
    node
  );
}
