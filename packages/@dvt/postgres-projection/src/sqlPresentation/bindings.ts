import type { PostgresAstNode } from '../postgresAst.js';

import { namesAt, payload, reject, type SqlObject, type SqlPath } from './syntax.js';

export type SqlReference = Readonly<{ input: SqlInput; column: string }>;
export type SqlTarget = Readonly<{
  name: string;
  target: SqlObject;
  value: PostgresAstNode;
  reference: SqlReference;
}>;
export type SqlInput = Readonly<{
  alias: string;
  columns: ReadonlySet<string>;
  scalarColumns?: ReadonlySet<string>;
  node: PostgresAstNode;
  range: SqlObject;
  path: SqlPath;
  select?: SqlSelect;
}>;
export type SqlSelect = Readonly<{
  ast: PostgresAstNode;
  statement: SqlObject;
  path: SqlPath;
  targets: readonly SqlTarget[];
  outputs: ReadonlyMap<string, SqlTarget>;
  inputs: readonly SqlInput[];
  references: ReadonlyMap<PostgresAstNode, SqlReference>;
  joins: readonly Readonly<{ path: SqlPath; payload: SqlObject }>[];
  where?: PostgresAstNode;
}>;

export type SqlReferences = Map<PostgresAstNode, SqlReference>;
export type SqlScope = Readonly<{
  inputs: ReadonlyMap<string, SqlInput>;
  references: SqlReferences;
}>;

export function inputScope(
  inputs: readonly SqlInput[],
  references: SqlReferences,
  path: SqlPath
): SqlScope {
  const byAlias = new Map<string, SqlInput>();
  for (const input of inputs) {
    if (byAlias.has(input.alias))
      reject('duplicate_binding', path, 'Input aliases collide in one scope.');
    byAlias.set(input.alias, input);
  }
  return { inputs: byAlias, references };
}

export function admitsScalar({ input, column }: SqlReference): boolean {
  return input.scalarColumns?.has(column) ?? true;
}

export function requireScalar(reference: SqlReference, path: SqlPath): void {
  if (!admitsScalar(reference))
    reject(
      'unsupported_shape',
      path,
      'The referenced physical column is outside the admitted scalar profile.'
    );
}

function resolveUnqualified(scope: SqlScope, name: string, path: SqlPath): SqlInput | undefined {
  let owner: SqlInput | undefined;
  for (const input of scope.inputs.values()) {
    if (!input.columns.has(name)) continue;
    if (owner !== undefined)
      reject('ambiguous_reference', path, 'Column reference has multiple input owners.');
    owner = input;
  }
  return owner;
}

function resolveQualified(scope: SqlScope, alias: string, name: string): SqlInput | undefined {
  const input = scope.inputs.get(alias);
  return input?.columns.has(name) ? input : undefined;
}

export function bindColumn(node: SqlObject, scope: SqlScope, path: SqlPath): SqlReference {
  const column = payload(node, 'ColumnRef', ['fields', 'location'], path);
  const fields = namesAt(column['fields'], path);
  if (fields.length < 1 || fields.length > 2)
    reject('unsupported_shape', path, 'Only scalar column references are admitted.');
  const name = fields.at(-1);
  if (name === undefined) reject('unknown_reference', path, 'Column name is absent.');
  const alias = fields.length === 2 ? fields[0] : undefined;
  const input =
    alias === undefined
      ? resolveUnqualified(scope, name, path)
      : resolveQualified(scope, alias, name);
  if (input === undefined)
    reject('unknown_reference', path, 'Unknown, external or whole-row reference.');
  const reference = { input, column: name };
  scope.references.set(node, reference);
  return reference;
}
