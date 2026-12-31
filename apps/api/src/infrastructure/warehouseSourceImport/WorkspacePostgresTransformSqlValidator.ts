/** Owned concern: ask the governed PostgreSQL server to analyze SQL without executing it. */
import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import { Client, type ClientConfig } from 'pg';

import {
  POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE,
  type IPostgresTransformSqlSemanticValidator,
  type PostgresTransformSqlDiagnosticCode,
  type PostgresValidationRequest,
  type PostgresTransformSqlValidationResult,
} from '../../application/ports/postgresTransformSqlValidation.js';

import { observePostgresPlans, POSTGRES_EXPLAIN_PREFIX } from './postgresPlanObservation.js';

type PostgresValidationClient = Pick<Client, 'connect' | 'query' | 'end'>;

const POSTGRES_SQL_VALIDATION_TIMEOUT_MS = 3000;

export class WorkspacePostgresTransformSqlValidator implements IPostgresTransformSqlSemanticValidator {
  private readonly clientFactory: (config: ClientConfig) => PostgresValidationClient;

  public constructor(
    private readonly options: {
      credentialResolver: IPostgresCredentialBindingResolver;
      clientFactory?: (config: ClientConfig) => PostgresValidationClient;
    }
  ) {
    this.clientFactory = options.clientFactory ?? ((config) => new Client(config));
  }

  public async validate(
    input: PostgresValidationRequest
  ): Promise<PostgresTransformSqlValidationResult> {
    let connectionString: string | null;
    try {
      connectionString = await this.options.credentialResolver.resolveCredential(
        input.credentialRef
      );
    } catch (error) {
      return unavailable();
    }
    if (connectionString === null || connectionString.trim().length === 0) {
      return unavailable();
    }

    const client = this.clientFactory({
      connectionString,
      connectionTimeoutMillis: POSTGRES_SQL_VALIDATION_TIMEOUT_MS,
      query_timeout: POSTGRES_SQL_VALIDATION_TIMEOUT_MS,
    });
    return this.plan(client, input);
  }

  private async plan(
    client: PostgresValidationClient,
    input: PostgresValidationRequest
  ): Promise<PostgresTransformSqlValidationResult> {
    let connected = false;
    let transactionStarted = false;
    try {
      await client.connect();
      connected = true;
      await client.query(
        !observing(input)
          ? 'begin transaction read only'
          : 'begin transaction isolation level repeatable read read only'
      );
      transactionStarted = true;
      await client.query(`set local statement_timeout = '${POSTGRES_SQL_VALIDATION_TIMEOUT_MS}ms'`);
      return await explain(client, input);
    } catch (error) {
      return planningFailure(error, input, connected);
    } finally {
      if (transactionStarted) {
        await client.query('rollback').catch(() => undefined);
      }
      await client.end().catch(() => undefined);
    }
  }
}

function observing(input: PostgresValidationRequest): boolean {
  return input.plan !== undefined || input.comparisonSql !== undefined;
}

function planningFailure(
  error: unknown,
  input: PostgresValidationRequest,
  connected: boolean
): PostgresTransformSqlValidationResult {
  if (!connected || observing(input)) return unavailable();
  return isConnectionFailure(error) ? unavailable() : invalidPostgresSql(error, input.sql);
}

async function explain(
  client: PostgresValidationClient,
  input: PostgresValidationRequest
): Promise<PostgresTransformSqlValidationResult> {
  if (observing(input))
    return {
      status: 'valid',
      observation: await observePostgresPlans(client, input),
    };
  await client.query(`${POSTGRES_EXPLAIN_PREFIX}${input.sql}`);
  return { status: 'valid' };
}

function invalidPostgresSql(error: unknown, sql: string): PostgresTransformSqlValidationResult {
  const code = postgresDiagnosticCode(error);
  const startOffset = postgresErrorOffset(error, sql, POSTGRES_EXPLAIN_PREFIX.length);
  return {
    status: 'invalid',
    diagnostics: [
      {
        code,
        source: 'postgres',
        message: error instanceof Error ? error.message : 'PostgreSQL rejected the SQL.',
        ...(startOffset === undefined
          ? {}
          : { startOffset, endOffset: Math.min(sql.length, startOffset + 1) }),
      },
    ],
  };
}

function unavailable(): PostgresTransformSqlValidationResult {
  return {
    status: 'unavailable',
    diagnostics: [
      {
        code: POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.connectionUnavailable,
        source: 'connection',
        message: 'The governed PostgreSQL connection is unavailable.',
      },
    ],
  };
}

function postgresDiagnosticCode(error: unknown): PostgresTransformSqlDiagnosticCode {
  const code = errorCode(error);
  if (code === '42P01') return POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.undefinedTable;
  if (code === '42703') return POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.undefinedColumn;
  if (code === '42601') return POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.syntaxError;
  return POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.postgresError;
}

function postgresErrorOffset(
  error: unknown,
  sql: string,
  prefixLength: number
): number | undefined {
  const position = Number(diagnosticField(error, 'position'));
  if (!Number.isSafeInteger(position) || position <= 0) {
    return undefined;
  }
  const sqlOffset = position - 1 - prefixLength;
  if (sqlOffset < 0) {
    return undefined;
  }
  return Math.min(sqlOffset, Math.max(0, sql.length - 1));
}

function isConnectionFailure(error: unknown): boolean {
  return new Set(['28P01', '3D000', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT']).has(
    errorCode(error) ?? ''
  );
}

function diagnosticField(error: unknown, key: 'code' | 'position'): unknown {
  if (typeof error !== 'object' || error === null) return undefined;
  return Reflect.get(error, key);
}

function errorCode(error: unknown): string | undefined {
  const code = diagnosticField(error, 'code');
  return typeof code === 'string' ? code : undefined;
}
