/** Execute one structurally admitted SELECT through a private read-only PostgreSQL session. */
import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import { Client, DatabaseError, type FieldDef } from 'pg';
import Cursor from 'pg-cursor';

import {
  WorkspaceSqlQueryError,
  type IWorkspaceSqlExecutor,
} from '../../application/ports/sqlWorksheet.js';
import {
  postgresSampleTypes,
  serializePostgresSampleCell,
} from '../postgres/postgresDataSampleSerialization.js';
import { postgresFieldTypeNames } from '../postgres/postgresFieldTypeNames.js';
import { readPostgresCursorBatch } from '../postgres/readPostgresCursorBatch.js';

import { admitSql, type AdmittedWorksheetSql } from './sqlWorksheetStatementPolicy.js';
import {
  unresolvedWorksheetColumn,
  unresolvedWorksheetRelation,
} from './unresolvedWorksheetRelation.js';
import { failure, transportFailure } from './worksheetQueryFailure.js';

type SqlClient = Pick<Client, 'connect' | 'end' | 'query'>;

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
): Promise<{ fields: readonly FieldDef[]; rows: unknown[][] }> {
  const cursor = client.query(
    new Cursor<unknown[]>(statement.sql, [], {
      rowMode: 'array',
      types: postgresSampleTypes,
    })
  );
  try {
    const { rows, result } = await readPostgresCursorBatch(cursor, limit + 1);
    if (!result) throw new Error('Missing PostgreSQL row description.');
    return { rows, fields: result.fields };
  } catch (error) {
    throw worksheetCursorError(statement, error);
  } finally {
    await cursor.close();
  }
}

function worksheetCursorError(statement: AdmittedWorksheetSql, error: unknown): unknown {
  if (!(error instanceof DatabaseError)) return error;
  const offset = Number(error.position) - 1;
  if (error.code === '42P01') return unresolvedWorksheetRelation(statement, offset);
  if (error.code === '42703') return unresolvedWorksheetColumn(statement, offset);
  return error;
}

async function executeReadOnly(client: SqlClient, sql: AdmittedWorksheetSql, limit: number) {
  let connected = false;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  try {
    await client.connect();
    connected = true;
    // pg's callback timeout cannot bound a cursor. End the dedicated session on expiry.
    const timeout = new Promise<never>((_, reject) => {
      deadline = setTimeout(
        () => reject(failure('query_timeout', 'The SQL query timed out.')),
        3000
      );
    });
    return await Promise.race([readWorksheetTransaction(client, sql, limit), timeout]);
  } catch (error) {
    if (error instanceof WorkspaceSqlQueryError) throw error;
    throw transportFailure(error, connected);
  } finally {
    clearTimeout(deadline);
    await client.end().catch(() => undefined);
  }
}

async function readWorksheetTransaction(
  client: SqlClient,
  sql: AdmittedWorksheetSql,
  limit: number
) {
  await client.query('begin transaction read only');
  try {
    await client.query('set local statement_timeout = 3000');
    const result = await queryWorksheetRows(client, sql, limit);
    const typeNames = await postgresFieldTypeNames(client, result.fields);
    await client.query('commit');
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
    await client.query('rollback').catch(() => undefined);
    throw error;
  }
}
