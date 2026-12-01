import type { PostgresAstNode } from '@dvt/postgres-projection';

/** Positional parameters are ParamRef nodes, including inside nested SELECTs. */
export function hasPostgresSqlParameters(ast: PostgresAstNode): boolean {
  const pending: unknown[] = [ast];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node == null || typeof node !== 'object') continue;
    if (Object.hasOwn(node, 'ParamRef')) return true;
    pending.push(...Object.values(node));
  }
  return false;
}
