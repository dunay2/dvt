import type { PostgresAstNode } from '../postgresAst.js';

import type { SqlInput, SqlSelect } from './bindings.js';
import {
  andTerms,
  column,
  conjunction,
  mapReferences,
  projected,
  replaceSqlNode,
  selectAst,
  withWhere,
} from './rewriteSyntax.js';
import type { SqlRewrite } from './rules.js';
import { sqlObject } from './syntax.js';

function referencedInputs(expression: PostgresAstNode, view: SqlSelect): ReadonlySet<SqlInput> {
  const inputs = new Set<SqlInput>();
  const collect = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(collect);
      return;
    }
    const node = sqlObject(value);
    if (node === undefined) return;
    const reference = view.references.get(node);
    if (reference !== undefined) inputs.add(reference.input);
    else Object.values(node).forEach(collect);
  };
  collect(expression);
  return inputs;
}

export function pushDownPredicate(view: SqlSelect): SqlRewrite | undefined {
  if (view.where === undefined) return undefined;
  const terms = andTerms(view.where);
  for (const [index, term] of terms.entries()) {
    const inputs = referencedInputs(term, view);
    if (inputs.size !== 1) continue;
    const input = inputs.values().next().value;
    if (input?.select === undefined) continue;
    const child = input.select;
    const moved = mapReferences(term, view, (reference) =>
      column(projected(input, reference.column))
    );
    const nested = selectAst(child, withWhere(child.statement, conjunction([child.where, moved])));
    const nextInput = { ...input.node, RangeSubselect: { ...input.range, subquery: nested } };
    const statement = replaceSqlNode(view.statement, input.path, nextInput);
    return {
      ast: selectAst(
        view,
        withWhere(statement, conjunction(terms.filter((_term, position) => position !== index)))
      ),
      rule: 'SQLREAD1.PREDICATE_PUSHDOWN',
      path: [...view.path, 'SelectStmt', ...input.path],
    };
  }
  return undefined;
}
