/** Check each masked dbt call against a bare PostgreSQL input relation at its byte offset. */
import type { PostgresAstNode } from '@dvt/postgres-projection';

import { somePostgresAstNode } from './postgresSqlParameters.js';
import { parsePostgresSelect } from './postgresTransformSqlPolicy.js';

function readRelation(node: object, text: Buffer): string | undefined {
  if (!('RangeVar' in node)) return;
  const relation = node.RangeVar as {
    relname: string;
    location: number;
    schemaname?: string;
    catalogname?: string;
  };
  if (relation.schemaname || relation.catalogname) return;
  const { location, relname } = relation;
  // A quoted identifier has the same AST name but starts at the opening quote.
  return text.toString('utf8', location, location + relname.length) === relname
    ? relname
    : undefined;
}

function collectRelations(ast: PostgresAstNode, text: Buffer): Set<string> {
  const names = new Set<string>();
  somePostgresAstNode(ast, (node) => {
    const relation = readRelation(node, text);
    if (relation) names.add(relation);
    return false;
  });
  return names;
}

export async function readWorksheetDbtStatement(
  text: string,
  calls: ReadonlyMap<string, string>
): Promise<string | null> {
  const parsed = await parsePostgresSelect(text);
  if (parsed.status !== 'valid') return null;
  const bytes = Buffer.from(text);
  const relations = collectRelations(parsed.ast, bytes);
  if (![...calls.keys()].every((key) => relations.has(key))) return null;
  const end = parsed.byteLength === undefined ? undefined : parsed.byteOffset + parsed.byteLength;
  return bytes.subarray(parsed.byteOffset, end).toString('utf8');
}
