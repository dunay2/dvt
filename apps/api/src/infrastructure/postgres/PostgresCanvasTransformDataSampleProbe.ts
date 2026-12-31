/** Owned concern: execute server-owned Transform SQL as one bounded, read-only PostgreSQL sample. */
import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import { POSTGRES_PREVIEW_PROTOCOL, TRANSFORM_DATA_SAMPLE_MAX_LIMIT } from '@dvt/contracts';
import { Client, DatabaseError, type QueryResult } from 'pg';

import type {
  CanvasTransformDataSampleFailureReason,
  CanvasTransformDataSampleProbeInput,
  CanvasTransformDataSampleProbeResult,
  ICanvasTransformDataSampleProbe,
} from '../../application/ports/canvasTransformDataSample.js';
import { CanvasTransformDataSampleUnavailableError } from '../../application/ports/canvasTransformDataSample.js';
import { WarehouseSourceDiscoveryFailedError } from '../../application/ports/warehouseSourceImport.js';
import { assertPostgresWarehouseDatabase } from '../warehouseSourceImport/assertPostgresWarehouseDatabase.js';

import {
  postgresSampleTypes,
  serializePostgresSampleCell,
} from './postgresDataSampleSerialization.js';
import { postgresFieldTypeNames } from './postgresFieldTypeNames.js';
import { sampleSql } from './postgresPreviewSql.js';

type PostgresSampleClient = Pick<Client, 'connect' | 'query' | 'end'>;

const TRANSFORM_DATA_SAMPLE_TIMEOUT_MS = POSTGRES_PREVIEW_PROTOCOL.statementTimeoutMs;

export class PostgresCanvasTransformDataSampleProbe implements ICanvasTransformDataSampleProbe {
  public constructor(
    private readonly options: {
      readonly credentialResolver: IPostgresCredentialBindingResolver;
      readonly now: () => Date;
      readonly createClient?: (connectionString: string) => PostgresSampleClient;
    }
  ) {}

  public async previewTransformRows(
    input: CanvasTransformDataSampleProbeInput
  ): Promise<CanvasTransformDataSampleProbeResult> {
    requirePostgresSample(input);
    const client = await this.openClient(input.credentialRef);
    try {
      await client.connect();
      const result = await runSampleTransaction(client, input);
      return {
        ...result,
        queriedAt: this.options.now().toISOString(),
        navigation: 'bounded-first-page',
      };
    } catch (error) {
      throw sampleError(error);
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  private async openClient(credentialRef: string): Promise<PostgresSampleClient> {
    const connectionString = await this.options.credentialResolver.resolveCredential(credentialRef);
    if (!connectionString?.trim())
      throw new CanvasTransformDataSampleUnavailableError('connection_mismatch');
    const createClient =
      this.options.createClient ??
      ((value: string) => new Client({ connectionString: value, types: postgresSampleTypes }));
    return createClient(connectionString);
  }
}

function sampleError(cause: unknown): CanvasTransformDataSampleUnavailableError {
  if (cause instanceof CanvasTransformDataSampleUnavailableError) return cause;
  if (
    cause instanceof WarehouseSourceDiscoveryFailedError &&
    cause.reason === 'invalid_credentials'
  )
    return new CanvasTransformDataSampleUnavailableError('connection_mismatch', { cause });
  if (!(cause instanceof DatabaseError))
    return new CanvasTransformDataSampleUnavailableError('query_failed', { cause });
  const sqlState = cause.code;
  return new CanvasTransformDataSampleUnavailableError(
    postgresSampleFailureReason(cause),
    sqlState == null ? { cause } : { cause, sqlState }
  );
}

function postgresSampleFailureReason(cause: DatabaseError): CanvasTransformDataSampleFailureReason {
  if (cause.code === '22P02') return 'invalid_text_representation';
  return isUnsupportedFullJoin(cause) ? 'full_join_predicate_unsupported' : 'query_failed';
}

function isUnsupportedFullJoin(cause: DatabaseError): boolean {
  if (cause.code !== '0A000') return false;
  return cause.file === 'joinrels.c' && cause.routine === 'populate_joinrel_with_paths';
}

function requirePostgresSample(input: CanvasTransformDataSampleProbeInput): void {
  if (input.type !== 'postgres')
    throw new CanvasTransformDataSampleUnavailableError('connection_mismatch');
  const bounded =
    Number.isInteger(input.limit) &&
    input.limit >= 1 &&
    input.limit <= TRANSFORM_DATA_SAMPLE_MAX_LIMIT;
  if (!bounded) throw new CanvasTransformDataSampleUnavailableError('connection_mismatch');
}

type SampleRows = QueryResult<Readonly<Record<string, unknown>>>;
type SamplePage = Pick<CanvasTransformDataSampleProbeResult, 'columns' | 'rows' | 'truncated'>;

async function runSampleTransaction(
  client: PostgresSampleClient,
  input: CanvasTransformDataSampleProbeInput
): Promise<SamplePage> {
  await client.query('begin transaction isolation level repeatable read read only');
  try {
    await client.query(`set local statement_timeout = '${TRANSFORM_DATA_SAMPLE_TIMEOUT_MS}ms'`);
    await assertPostgresWarehouseDatabase(client, input.database);
    const result = await client.query<Readonly<Record<string, unknown>>>(
      sampleSql(input.sql, input.orderBy),
      [input.limit + 1]
    );
    const typeNames = await postgresFieldTypeNames(client, result.fields ?? []);
    const page = sampleResult(result, input.limit, typeNames);
    await client.query('commit');
    return page;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  }
}

function sampleResult(result: SampleRows, limit: number, typeNames: readonly string[]): SamplePage {
  const fields = result.fields ?? [];
  const columns = fields.map((field, index) => ({
    name: field.name,
    type: typeNames[index]!,
    nullable: true,
  }));
  const rows = result.rows.slice(0, limit).map((row) => ({
    values: fields.map((field) => serializePostgresSampleCell(row[field.name])),
  }));
  return { columns, rows, truncated: result.rows.length > limit };
}
