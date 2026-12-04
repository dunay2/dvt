import { pgQualifiedColumnRef, type PostgresAstNode } from '../postgresAst.js';
import { pgAnd } from '../postgresPredicateAst.js';

import type { SqlInput, SqlReference, SqlSelect } from './bindings.js';
import { sqlObject, type SqlObject, type SqlPath } from './syntax.js';

export type ReferenceMapper = (reference: SqlReference) => PostgresAstNode;

export function invariant(message: string): never {
  throw new Error(`SQL presentation admission invariant: ${message}`);
}

export function replaceSqlNode(
  root: SqlObject,
  path: SqlPath,
  replacement: PostgresAstNode
): PostgresAstNode {
  const replace = (value: unknown, index: number): unknown => {
    if (index === path.length) return replacement;
    const segment = path[index];
    const replaceChild = (child: unknown): unknown => replace(child, index + 1);
    if (typeof segment === 'number') return replaceArrayItem(value, segment, replaceChild);
    if (segment === undefined) return invalidPath();
    return replaceProperty(value, segment, replaceChild);
  };
  return sqlObject(replace(root, 0)) ?? invariant('replacement must retain an AST object');
}

function replaceArrayItem(
  value: unknown,
  index: number,
  replace: (value: unknown) => unknown
): readonly unknown[] {
  if (!Array.isArray(value)) return invalidPath();
  const inRange = index >= 0 && index < value.length;
  if (!inRange) return invalidPath();
  const result = [...value];
  result[index] = replace(value[index]);
  return result;
}

function replaceProperty(
  value: unknown,
  key: string,
  replace: (value: unknown) => unknown
): SqlObject {
  const node = sqlObject(value);
  if (node === undefined || !Object.hasOwn(node, key)) return invalidPath();
  return { ...node, [key]: replace(node[key]) };
}

function invalidPath(): never {
  return invariant('structural path no longer identifies its admitted node');
}

export function column(reference: SqlReference): PostgresAstNode {
  return pgQualifiedColumnRef(reference.input.alias, reference.column);
}

export function mapReferences(
  value: PostgresAstNode,
  view: SqlSelect,
  mapper: ReferenceMapper
): PostgresAstNode {
  const rewrite = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(rewrite);
    const node = sqlObject(value);
    if (node === undefined) return value;
    if (node['ColumnRef'] !== undefined) {
      const reference = view.references.get(node);
      return reference === undefined
        ? invariant('reference belongs to another SELECT scope')
        : mapper(reference);
    }
    return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, rewrite(child)]));
  };
  return sqlObject(rewrite(value)) ?? invariant('an expression must remain an AST object');
}

export function targets(view: SqlSelect, mapper: ReferenceMapper): readonly PostgresAstNode[] {
  return view.targets.map((target) => ({
    ResTarget: {
      ...target.target,
      name: target.name,
      val: mapReferences(target.value, view, mapper),
    },
  }));
}

export function andTerms(expression: PostgresAstNode): readonly PostgresAstNode[] {
  const bool = sqlObject(expression['BoolExpr']);
  return bool?.['boolop'] === 'AND_EXPR' && Array.isArray(bool['args'])
    ? (bool['args'] as readonly PostgresAstNode[]).flatMap(andTerms)
    : [expression];
}

export function conjunction(
  expressions: readonly (PostgresAstNode | undefined)[]
): PostgresAstNode | undefined {
  const terms = expressions.flatMap((expression) =>
    expression === undefined ? [] : andTerms(expression)
  );
  return terms.length > 1 ? pgAnd(terms) : terms[0];
}

export function withWhere(statement: SqlObject, where: PostgresAstNode | undefined): SqlObject {
  const result = { ...statement };
  delete result['whereClause'];
  if (where !== undefined) result['whereClause'] = where;
  return result;
}

export function selectAst(view: SqlSelect, statement: SqlObject): PostgresAstNode {
  return { ...view.ast, SelectStmt: statement };
}

export function rewriteOwn(
  view: SqlSelect,
  statement: SqlObject,
  mapper: ReferenceMapper
): SqlObject {
  let result: SqlObject = { ...statement, targetList: targets(view, mapper) };
  if (view.where !== undefined)
    result = { ...result, whereClause: mapReferences(view.where, view, mapper) };
  for (const join of view.joins) {
    const quals = sqlObject(join.payload['quals']);
    if (quals !== undefined)
      result = replaceSqlNode(result, [...join.path, 'quals'], mapReferences(quals, view, mapper));
  }
  return result;
}

export function projected(input: SqlInput, name: string): SqlReference {
  return (
    input.select?.outputs.get(name)?.reference ?? invariant('subquery output binding is absent')
  );
}
