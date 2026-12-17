/** Attach uncorrelated single-value results after binding the surrounding SELECT. */
import {
  JoinRel_JoinType,
  type Rel,
  type FetchRel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';

import {
  sourceError,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { combineSqlSources } from './relations.js';
import type { SqlTargetSelection } from './selection.js';

type Targets = Readonly<{ scope: SqlScope; computed: ReadonlyMap<number, SqlTargetSelection> }>;

function scalarQuery(target: unknown): PostgresAstNode | undefined {
  const item = sqlObject(sqlObject(target)['ResTarget']);
  const val = sqlObject(item['val']);
  if (val['SubLink'] == null) return;
  const link = sqlObject(val['SubLink']);
  if (link['subLinkType'] !== 'EXPR_SUBLINK' || link['testexpr'] != null)
    return sourceError('unsupported_sql', 'Only a scalar SELECT can be used as a target.', link);
  return sqlObject(link['subselect']);
}

function singleton(rel: Rel): boolean {
  const variant = rel.relType;
  switch (variant.case) {
    case 'project':
    case 'sort':
    case 'filter':
      return singleton(variant.value.input!);
    case 'aggregate':
      return variant.value.groupings.length === 1 && variant.value.groupingExpressions.length === 0;
    case 'fetch':
      return isSingleRowLimit(variant.value);
    default:
      return false;
  }
}

function isSingleRowLimit(fetch: FetchRel): boolean {
  const count = fetch.countExpr?.rexType;
  if (count?.case !== 'literal') return false;
  const literal = count.value.literalType;
  return literal.case === 'i64' && literal.value === 1n;
}

function scalarInput(state: SqlCompilationState, left: SqlScope, right: SqlScope): SqlScope {
  if (right.entry.fields.length !== 1 || !singleton(right.entry.relation))
    return sourceError(
      'unsupported_sql',
      'A scalar SELECT must return one column and at most one row.'
    );
  const joined = combineSqlSources(state, left, right, {
    type: JoinRel_JoinType.LEFT,
    predicate: { A_Const: { boolval: { boolval: true } } },
  });
  // An empty scalar becomes NULL and never expands the surrounding star namespace.
  return { entry: joined.entry, bindings: left.bindings };
}

export function bindScalarTargets(
  state: SqlCompilationState,
  select: PostgresAstNode,
  prepare: (node: PostgresAstNode) => Targets,
  compile: (node: PostgresAstNode) => SqlScope
): Targets {
  const targets = sqlList(select['targetList']);
  const queries = targets.map(scalarQuery);
  if (!queries.some(Boolean)) return prepare(select);
  const local = targets.filter((_, i) => !queries[i]);
  const prepared = prepare({ ...select, targetList: local });
  let scope = prepared.scope;
  const computed = new Map<number, SqlTargetSelection>();
  let position = 0;
  for (const [index, query] of queries.entries()) {
    if (!query) {
      const target = prepared.computed.get(position++);
      if (target) computed.set(index, target);
      continue;
    }
    const input = compile(query);
    const ordinal = scope.entry.fields.length;
    scope = scalarInput(state, scope, input);
    computed.set(index, { name: input.entry.fields[0]!.displayName!, ordinal });
  }
  return { scope, computed };
}
