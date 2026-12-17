/**
 * Own worksheet statement admission before credentials or provider transport.
 * @baseline GH-3951: ExecuteWorkspaceSql owns an independent, bounded read-only SELECT.
 * @decision Reuse structural parsing and reject parameter references without a binding map.
 * @consequence Literal dollar-number text remains data; other SQL rails retain their own policy.
 */
import { ExecuteWorkspaceSqlRequestSchema } from '@dvt/contracts';
import type { PostgresAstNode } from '@dvt/postgres-projection';

import type { PostgresTransformSqlValidationResult } from '../../application/ports/postgresTransformSqlValidation.js';
import {
  WorkspaceSqlQueryError,
  type IWorkspaceSqlExecutor,
} from '../../application/ports/sqlWorksheet.js';
import { hasPostgresSqlParameters } from '../../application/services/postgresSqlParameters.js';
import {
  parsePostgresSelect,
  type ParsedPostgresSelect,
} from '../../application/services/postgresTransformSqlPolicy.js';

export type AdmittedWorksheetSql = Readonly<{
  sql: string;
  limit: number;
  byteOffset: number;
  startOffset: number;
  ast: PostgresAstNode;
}>;

export async function admitSql(
  input: Pick<Parameters<IWorkspaceSqlExecutor['execute']>[0], 'sql' | 'limit'>
): Promise<AdmittedWorksheetSql> {
  const validRequest = ExecuteWorkspaceSqlRequestSchema.pick({ sql: true, limit: true }).safeParse({
    sql: input.sql,
    limit: input.limit,
  });
  if (!validRequest.success || validRequest.data.sql.includes('\u0000'))
    throw new WorkspaceSqlQueryError({
      code: 'sql_invalid',
      message: 'The SQL text or row limit is invalid.',
    });
  const { sql, limit } = validRequest.data;
  const admitted = await parsePostgresSelect(sql);
  if (admitted.status === 'invalid') throw worksheetSqlValidationFailure(admitted.diagnostics);
  if (hasPostgresSqlParameters(admitted.ast))
    throw new WorkspaceSqlQueryError({
      code: 'sql_invalid',
      message: 'SQL parameters are not supported in the worksheet.',
    });
  return admittedStatement(sql, limit, admitted);
}

function admittedStatement(
  sql: string,
  limit: number,
  admitted: ParsedPostgresSelect
): AdmittedWorksheetSql {
  // Use only the admitted statement. PostgreSQL excludes its semicolon from stmt_len.
  const { byteOffset, byteLength: length } = admitted;
  const bytes = Buffer.from(sql);
  const end = length == null ? bytes.length : byteOffset + length;
  return {
    sql: bytes.subarray(byteOffset, end).toString(),
    limit,
    byteOffset,
    startOffset: bytes.subarray(0, byteOffset).toString().length,
    ast: admitted.ast,
  };
}

function worksheetSqlValidationFailure(
  diagnostics: Extract<PostgresTransformSqlValidationResult, { status: 'invalid' }>['diagnostics']
): WorkspaceSqlQueryError {
  return new WorkspaceSqlQueryError({
    code: 'sql_invalid',
    message: 'The SQL statement is not an admitted SELECT.',
    diagnostics: diagnostics.map(({ message, startOffset, endOffset }) => ({
      message,
      ...(startOffset === undefined ? {} : { startOffset }),
      ...(endOffset === undefined ? {} : { endOffset }),
    })),
  });
}
