/** Owned concern: execute server-owned Transform SQL as one bounded, read-only PostgreSQL sample. */
import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import { TRANSFORM_DATA_SAMPLE_MAX_LIMIT } from '@dvt/contracts';
import { Client, DatabaseError, type QueryResult } from 'pg';

import type {
  CanvasTransformDataSampleProbeInput,
  CanvasTransformDataSampleProbeResult,
  ICanvasTransformDataSampleProbe,
} from '../../application/ports/canvasTransformDataSample.js';
import { CanvasTransformDataSampleUnavailableError } from '../../application/ports/canvasTransformDataSample.js';

import {
  postgresTypeNameFromDataTypeId,
  serializePostgresSampleCell,
} from './postgresDataSampleSerialization.js';

type PostgresSampleClient = Pick<Client, 'connect' | 'query' | 'end'>;

const TRANSFORM_DATA_SAMPLE_TIMEOUT_MS = 3000;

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
      this.options.createClient ?? ((value: string) => new Client({ connectionString: value }));
    return createClient(connectionString);
  }
}

function sampleError(cause: unknown): CanvasTransformDataSampleUnavailableError {
  if (cause instanceof CanvasTransformDataSampleUnavailableError) return cause;
  const sqlState = cause instanceof DatabaseError ? cause.code : undefined;
  return new CanvasTransformDataSampleUnavailableError(
    'query_failed',
    sqlState === undefined ? { cause } : { cause, sqlState }
  );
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
    const result = await client.query<Readonly<Record<string, unknown>>>(sampleSql(input));
    const page = sampleResult(result, input.limit);
    await client.query('commit');
    return page;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  }
}

function sampleSql(input: CanvasTransformDataSampleProbeInput): string {
  const keys = input.orderBy?.map(
    (key) => `${quoteIdentifier(key.name)} ${key.direction} NULLS ${key.nulls}`
  );
  const order = keys?.length ? ' order by ' + keys.join(', ') : '';
  return `select * from (
${withoutTrailingSemicolon(input.sql)}
) as dvt_transform_preview${order} limit ${input.limit + 1}`;
}

function sampleResult(result: SampleRows, limit: number): SamplePage {
  const fields = result.fields ?? [];
  const columns = fields.map((field) => ({
    name: field.name,
    type: postgresTypeNameFromDataTypeId(field.dataTypeID),
    nullable: true,
  }));
  const rows = result.rows.slice(0, limit).map((row) => ({
    values: fields.map((field) => serializePostgresSampleCell(row[field.name])),
  }));
  return { columns, rows, truncated: result.rows.length > limit };
}

function withoutTrailingSemicolon(sql: string): string {
  return sql.trim().replace(/;\s*$/, '');
}

function quoteIdentifier(value: string): string {
  if (value.length === 0 || value !== value.trim()) {
    throw new CanvasTransformDataSampleUnavailableError('query_failed');
  }
  return `"${value.replaceAll('"', '""')}"`;
}
