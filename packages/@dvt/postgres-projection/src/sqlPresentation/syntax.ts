import type { PostgresAstNode } from '../postgresAst.js';

export type SqlObject = PostgresAstNode;
export type SqlPath = readonly (string | number)[];
export type SqlPosition = Readonly<{ path: SqlPath; depth: number }>;
export type SqlDiagnostic = Readonly<{
  code:
    | 'ambiguous_reference'
    | 'duplicate_binding'
    | 'invalid_resolution'
    | 'missing_resolution'
    | 'resolution_limit'
    | 'unknown_reference'
    | 'unsupported_shape';
  path: string;
}>;

export class SqlAdmissionError extends Error {
  constructor(readonly diagnostic: SqlDiagnostic) {
    super(diagnostic.code);
  }
}

export function sqlPath(path: SqlPath): string {
  return '$' + path.map((part) => (typeof part === 'number' ? `[${part}]` : `.${part}`)).join('');
}

export function childPosition({ path, depth }: SqlPosition, ...suffix: SqlPath): SqlPosition {
  return { path: [...path, ...suffix], depth: depth + 1 };
}

export function reject(code: SqlDiagnostic['code'], path: SqlPath): never {
  throw new SqlAdmissionError({ code, path: sqlPath(path) });
}

export function sqlObject(value: unknown): SqlObject | undefined {
  if (value === null || typeof value !== 'object') return undefined;
  return Array.isArray(value) ? undefined : (value as SqlObject);
}

export function objectAt(value: unknown, path: SqlPath): SqlObject {
  return sqlObject(value) ?? reject('unsupported_shape', path);
}

export function keys(node: SqlObject, allowed: readonly string[], path: SqlPath): void {
  if (Object.keys(node).some((key) => !allowed.includes(key))) {
    reject('unsupported_shape', path);
  }
}

export function payload(
  node: SqlObject,
  tag: string,
  allowed: readonly string[],
  path: SqlPath
): SqlObject {
  keys(node, [tag], path);
  const body = objectAt(node[tag], path);
  keys(body, allowed, path);
  return body;
}

export function arrayAt(value: unknown, path: SqlPath): readonly unknown[] {
  if (!Array.isArray(value)) reject('unsupported_shape', path);
  if (value.length > 10000) reject('resolution_limit', path);
  return value;
}

export function hasName(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

export function isBoundedName(value: unknown): value is string {
  return hasName(value) && value.length <= 1024;
}

export function nameAt(value: unknown, path: SqlPath): string {
  if (!isBoundedName(value)) reject('unsupported_shape', path);
  return value;
}

function stringAt(value: unknown, path: SqlPath): string {
  return nameAt(payload(objectAt(value, path), 'String', ['sval'], path)['sval'], path);
}

export function namesAt(value: unknown, path: SqlPath): readonly string[] {
  return arrayAt(value, path).map((part) => stringAt(part, path));
}

export function builtinName(names: readonly string[]): string | undefined {
  if (names.length === 1) return names[0];
  if (names.length === 2 && names[0] === 'pg_catalog') return names[1];
  return undefined;
}

export function isDefault(value: unknown, expected: unknown): boolean {
  return value === undefined || value === expected;
}

export class SqlSyntaxTraversal {
  private nodes = 0;
  private readonly active = new WeakSet<object>();

  visit<T>(value: unknown, { path, depth }: SqlPosition, read: (node: SqlObject) => T): T {
    const node = objectAt(value, path);
    if (depth > 64) return this.exhausted(path);
    if (++this.nodes > 10000) return this.exhausted(path);
    if (this.active.has(node)) return this.exhausted(path);
    this.active.add(node);
    try {
      return read(node);
    } finally {
      this.active.delete(node);
    }
  }

  private exhausted(path: SqlPath): never {
    return reject('resolution_limit', path);
  }
}
