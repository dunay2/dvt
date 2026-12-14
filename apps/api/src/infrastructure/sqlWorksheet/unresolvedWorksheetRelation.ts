/** Locate a PostgreSQL relation failure without exposing provider messages or guessing at aliases. */
import { WORKSPACE_SQL_IDENTIFIER_PATTERN, decodeWorkspaceSqlIdentifier } from '@dvt/contracts';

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

const firstIdentifier = new RegExp(`^${WORKSPACE_SQL_IDENTIFIER_PATTERN}`, 'u');

function locateRelation(statement: AdmittedWorksheetSql, position: number): SqlSpan | undefined {
  if (!Number.isSafeInteger(position) || position < 0) return;
  // PostgreSQL counts characters, libpg-query uses UTF-8 bytes and Monaco uses UTF-16.
  const prefix = Array.from(statement.sql).slice(0, position).join('');
  const offset = statement.byteOffset + Buffer.byteLength(prefix);
  const token = firstIdentifier.exec(statement.sql.slice(prefix.length))?.[0];
  if (token == null) return;
  if (!identifiesSingleRelation(statement.ast, decodeWorkspaceSqlIdentifier(token), offset)) return;
  const startOffset = statement.startOffset + prefix.length;
  return { startOffset, endOffset: startOffset + token.length };
}

const columnReference = new RegExp(
  '^' +
    WORKSPACE_SQL_IDENTIFIER_PATTERN +
    '(?:\\s*\\.\\s*' +
    WORKSPACE_SQL_IDENTIFIER_PATTERN +
    '){0,3}',
  'u'
);

function locateColumn(statement: AdmittedWorksheetSql, position: number): SqlSpan | undefined {
  if (!Number.isSafeInteger(position) || position < 0) return;
  const prefix = Array.from(statement.sql).slice(0, position).join('');
  const offset = statement.byteOffset + Buffer.byteLength(prefix);
  const known = somePostgresAstNode(
    statement.ast,
    (node) => 'ColumnRef' in node && worksheetAstObject(node.ColumnRef)?.location === offset
  );
  if (!known) return;
  const token = columnReference.exec(statement.sql.slice(prefix.length))?.[0];
  if (!token) return;
  const startOffset = statement.startOffset + prefix.length;
  return { startOffset, endOffset: startOffset + token.length };
}

export function unresolvedWorksheetColumn(
  statement: AdmittedWorksheetSql,
  position: number
): WorkspaceSqlQueryError {
  const message = 'A column could not be resolved.';
  const span = locateColumn(statement, position);
  return new WorkspaceSqlQueryError({
    code: 'undefined_column',
    message,
    ...(span ? { diagnostics: [{ message, ...span }] } : {}),
  });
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
