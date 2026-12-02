import type { PostgresAstNode } from '@dvt/postgres-projection';

/** Positional parameters are ParamRef nodes, including inside nested SELECTs. */
export function hasPostgresSqlParameters(ast: PostgresAstNode): boolean {
  return somePostgresAstNode(ast, (node) => Object.hasOwn(node, 'ParamRef'));
}

export function somePostgresAstNode(
  ast: PostgresAstNode,
  matches: (node: object) => boolean
): boolean {
  const pending: unknown[] = [ast];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node == null || typeof node !== 'object') continue;
    if (matches(node)) return true;
    pending.push(...Object.values(node));
  }
  return false;
}
