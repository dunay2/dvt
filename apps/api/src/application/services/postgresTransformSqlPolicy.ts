/** Owned concern: enforce the PostgreSQL SQL-first structural policy with the PostgreSQL parser. */
import type { PostgresAstNode } from '@dvt/postgres-projection';
import { hasSqlDetails, parse } from 'libpg-query';
import { deparse } from 'pgsql-deparser';

import {
  POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE,
  type PostgresTransformSqlValidationResult,
} from '../ports/postgresTransformSqlValidation.js';

import { somePostgresAstNode } from './postgresSqlParameters.js';

type PostgresParseResult = Readonly<{
  stmts?: readonly Readonly<{
    stmt?: Readonly<Record<string, unknown>>;
    stmt_location?: number;
    stmt_len?: number;
  }>[];
}>;

type PostgresTransformSqlStructuralResult =
  | Extract<PostgresTransformSqlValidationResult, { status: 'invalid' }>
  | Readonly<{ status: 'valid'; canonicalSql: string }>;

export async function validatePostgresTransformSqlStructure(
  sql: string
): Promise<PostgresTransformSqlStructuralResult> {
  const result = await parsePostgresTransformSqlStructure(sql);
  return result.status === 'invalid'
    ? result
    : { status: 'valid', canonicalSql: result.canonicalSql };
}

export async function parsePostgresTransformSqlStructure(
  sql: string
): Promise<
  | Extract<PostgresTransformSqlValidationResult, { status: 'invalid' }>
  | Readonly<{ status: 'valid'; canonicalSql: string; ast: PostgresAstNode }>
> {
  const result = await parsePostgresSelect(sql);
  if (result.status === 'invalid') return result;
  return {
    status: 'valid',
    canonicalSql: await deparse(result.parsed as Parameters<typeof deparse>[0]),
    ast: result.ast,
  };
}

export type ParsedPostgresSelect = Readonly<{
  status: 'valid';
  parsed: PostgresParseResult;
  ast: PostgresAstNode;
  byteOffset: number;
  byteLength?: number;
}>;

export async function parsePostgresSelect(
  sql: string
): Promise<
  Extract<PostgresTransformSqlValidationResult, { status: 'invalid' }> | ParsedPostgresSelect
> {
  if (sql.trim().length === 0) {
    return invalidPolicy(POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.sqlRequired, 'SQL is required.');
  }

  let parsed: PostgresParseResult;
  try {
    parsed = (await parse(sql)) as PostgresParseResult;
  } catch (error) {
    const startOffset = postgresParserOffset(error, sql);
    return {
      status: 'invalid',
      diagnostics: [
        {
          code: POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.syntaxError,
          source: 'parser',
          message: error instanceof Error ? error.message : 'PostgreSQL syntax is invalid.',
          ...(startOffset === undefined
            ? {}
            : { startOffset, endOffset: Math.min(sql.length, startOffset + 1) }),
        },
      ],
    };
  }

  const statements = parsed.stmts ?? [];
  if (statements.length !== 1) {
    return invalidPolicy(
      POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.multipleStatements,
      'Exactly one SQL statement is required.'
    );
  }

  const statement = statements[0]!;
  if (!hasSelectStatement(statement.stmt)) {
    return invalidPolicy(
      POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.unsupportedStatement,
      'Only SELECT statements are supported.'
    );
  }

  return {
    status: 'valid',
    parsed,
    ast: statement.stmt!,
    byteOffset: statement.stmt_location ?? 0,
    ...(statement.stmt_len == null ? {} : { byteLength: statement.stmt_len }),
  };
}

function prohibitedSelectEntry([key, value]: [string, unknown]): boolean {
  if (key.endsWith('Stmt')) return key !== 'SelectStmt';
  if (key === 'intoClause') return value != null;
  if (key !== 'lockingClause') return false;
  return Array.isArray(value) && value.length > 0;
}

function hasSelectStatement(statement: PostgresAstNode | undefined): boolean {
  if (statement == null || !Object.hasOwn(statement, 'SelectStmt')) return false;
  return !somePostgresAstNode(statement, (node) =>
    Object.entries(node).some(prohibitedSelectEntry)
  );
}

function invalidPolicy(
  code:
    | typeof POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.sqlRequired
    | typeof POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.multipleStatements
    | typeof POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.unsupportedStatement,
  message: string
): Extract<PostgresTransformSqlValidationResult, { status: 'invalid' }> {
  return {
    status: 'invalid',
    diagnostics: [{ code, source: 'policy', message }],
  };
}

function postgresParserOffset(error: unknown, sql: string): number | undefined {
  if (!hasSqlDetails(error)) {
    return undefined;
  }
  const offset = error.sqlDetails.cursorPosition;
  if (!Number.isSafeInteger(offset) || offset < 0) {
    return undefined;
  }
  return Math.min(offset, Math.max(0, sql.length - 1));
}
