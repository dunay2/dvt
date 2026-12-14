/** Execute one structurally admitted SELECT through a private read-only PostgreSQL session. */
import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import { Client, DatabaseError, type QueryArrayConfig } from 'pg';

import {
  WorkspaceSqlQueryError,
  type IWorkspaceSqlExecutor,
} from '../../application/ports/sqlWorksheet.js';
import {
  postgresSampleTypes,
  serializePostgresSampleCell,
} from '../postgres/postgresDataSampleSerialization.js';
import { postgresFieldTypeNames } from '../postgres/postgresFieldTypeNames.js';

import { admitSql, type AdmittedWorksheetSql } from './sqlWorksheetStatementPolicy.js';
import {
  unresolvedWorksheetColumn,
  unresolvedWorksheetRelation,
} from './unresolvedWorksheetRelation.js';

type SqlClient = Readonly<{
  connect(): Promise<unknown>;
  end(): Promise<unknown>;
  query(input: string | (QueryArrayConfig & Readonly<{ queryMode?: 'extended' }>)): Promise<
    Readonly<{
      fields: readonly Readonly<{ name: string; dataTypeID: number }>[];
      rows: readonly unknown[][];
    }>
  >;
}>;

export class PostgresWorkspaceSqlExecutor implements IWorkspaceSqlExecutor {
  public constructor(
    private readonly options: Readonly<{
      credentialResolver: IPostgresCredentialBindingResolver;
      createClient?: (connectionString: string) => SqlClient;
    }>
  ) {}

  public async execute(input: Parameters<IWorkspaceSqlExecutor['execute']>[0]) {
    if (input.type !== 'postgres')
      throw failure('provider_unsupported', 'This SQL provider is not supported.');
    const sql = await admitSql(input);
    const connectionString = await this.resolveConnection(input.credentialRef);
    const client =
      this.options.createClient?.(connectionString) ??
      new Client({
        connectionString,
        types: postgresSampleTypes,
        connectionTimeoutMillis: 3000,
        query_timeout: 3000,
      });
    return executeReadOnly(client, sql, input.limit);
  }

  private async resolveConnection(credentialRef: string | undefined): Promise<string> {
    try {
      if (credentialRef === undefined) throw new Error('Credential unavailable.');
      const value = await this.options.credentialResolver.resolveCredential(credentialRef);
      if (value === null || value.trim().length === 0) throw new Error('Credential unavailable.');
      return value;
    } catch {
      throw failure('connection_unavailable', 'The warehouse connection is unavailable.');
    }
  }
}

async function queryWorksheetRows(
  client: SqlClient,
  statement: AdmittedWorksheetSql,
  limit: number
): ReturnType<SqlClient['query']> {
  const prefix = 'select * from (\n';
  const { sql } = statement;
  try {
    return await client.query({
      text: `${prefix}${sql}\n) as dvt_sql_worksheet limit $1`,
      values: [limit + 1],
      rowMode: 'array',
      queryMode: 'extended',
    });
  } catch (error) {
    if (error instanceof DatabaseError) {
      const offset = Number(error.position) - 1 - prefix.length;
      if (error.code === '42P01') throw unresolvedWorksheetRelation(statement, offset);
      if (error.code === '42703') throw unresolvedWorksheetColumn(statement, offset);
    }
    throw error;
  }
}

async function executeReadOnly(client: SqlClient, sql: AdmittedWorksheetSql, limit: number) {
  let connected = false;
  let transaction = false;
  try {
    await client.connect();
    connected = true;
    await client.query('begin transaction read only');
    transaction = true;
    await client.query('set local statement_timeout = 3000');
    const result = await queryWorksheetRows(client, sql, limit);
    const typeNames = await postgresFieldTypeNames(client, result.fields);
    await client.query('commit');
    transaction = false;
    return {
      result: {
        columns: result.fields.map((field, index) => ({
          name: field.name,
          type: typeNames[index]!,
          nullable: true,
        })),
        rows: result.rows
          .slice(0, limit)
          .map((row) => ({ values: row.map(serializePostgresSampleCell) })),
      },
      truncated: result.rows.length > limit,
    };
  } catch (error) {
    if (transaction) await client.query('rollback').catch(() => undefined);
    if (error instanceof WorkspaceSqlQueryError) throw error;
    throw transportFailure(error, connected);
  } finally {
    await client.end().catch(() => undefined);
  }
}

function transportFailure(error: unknown, connected: boolean): WorkspaceSqlQueryError {
  if (!connected)
    return failure('connection_unavailable', 'The warehouse connection is unavailable.');
  if (isTimeout(error)) return failure('query_timeout', 'The SQL query timed out.');
  if (error instanceof DatabaseError && error.code === '22P02')
    return failure(
      'invalid_text_representation',
      'A text value cannot be converted to the requested type.'
    );
  return failure('query_failed', 'The SQL query could not be completed.');
}

function isTimeout(error: unknown): boolean {
  return (
    error instanceof Error &&
    (('code' in error && error.code === '57014') || error.message === 'Query read timeout')
  );
}

function failure(
  code: ConstructorParameters<typeof WorkspaceSqlQueryError>[0]['code'],
  message: string
) {
  return new WorkspaceSqlQueryError({ code, message });
}
