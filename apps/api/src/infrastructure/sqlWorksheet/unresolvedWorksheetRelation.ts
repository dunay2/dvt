/** Locate a PostgreSQL relation failure without exposing provider messages or guessing at aliases. */
import { WorkspaceSqlQueryError } from '../../application/ports/sqlWorksheet.js';
import { somePostgresAstNode } from '../../application/services/postgresSqlParameters.js';
import { worksheetAstObject } from '../../application/services/worksheetCanvasModelAst.js';

import type { AdmittedWorksheetSql } from './sqlWorksheetStatementPolicy.js';

function matchesRelation(node: object, name: string): number | undefined {
  if (!('RangeVar' in node)) return;
  const range = worksheetAstObject(node.RangeVar);
  if (range?.relname !== name) return;
  if (range.schemaname != null || range.catalogname != null) return;
  return typeof range.location === 'number' ? range.location : undefined;
}

function identifiesSingleRelation(
  ast: AdmittedWorksheetSql['ast'],
  name: string,
  offset: number
): boolean {
  const matchesPosition = somePostgresAstNode(
    ast,
    (node) => matchesRelation(node, name) === offset
  );
  if (!matchesPosition) return false;
  return !somePostgresAstNode(ast, (node) => {
    const location = matchesRelation(node, name);
    return location !== undefined && location !== offset;
  });
}

type SqlSpan = Readonly<{ startOffset: number; endOffset: number }>;

function readToken(text: string): Readonly<{ name: string; length: number }> | undefined {
  const token = /^(?:"(?:[^"]|"")*"|[a-zA-Z_][\w$\u0080-\uFFFF]*)/u.exec(text)?.[0];
  if (!token) return;
  const decoded = token.startsWith('"')
    ? token.slice(1, -1).replaceAll('""', '"')
    : token.toLowerCase();
  return { name: decoded, length: token.length };
}

function locateRelation(statement: AdmittedWorksheetSql, position: number): SqlSpan | undefined {
  if (!Number.isSafeInteger(position) || position < 0) return;
  // PostgreSQL counts characters, libpg-query uses UTF-8 bytes and Monaco uses UTF-16.
  const prefix = Array.from(statement.sql).slice(0, position).join('');
  const offset = statement.byteOffset + Buffer.byteLength(prefix);
  const token = readToken(statement.sql.slice(prefix.length));
  if (token == null) return;
  if (!identifiesSingleRelation(statement.ast, token.name, offset)) return;
  const startOffset = statement.startOffset + prefix.length;
  return { startOffset, endOffset: startOffset + token.length };
}

export function unresolvedWorksheetRelation(
  statement: AdmittedWorksheetSql,
  position: number
): WorkspaceSqlQueryError {
  const message = 'A table or table alias could not be resolved.';
  const span = locateRelation(statement, position);
  return new WorkspaceSqlQueryError({
    code: 'undefined_table',
    message,
    ...(span == null ? {} : { diagnostics: [{ message, ...span }] }),
  });
}
