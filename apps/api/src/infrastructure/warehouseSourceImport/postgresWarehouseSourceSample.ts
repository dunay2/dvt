import type { Client } from 'pg';

import {
  SourceObjectNotFoundError,
  WarehouseSourceDataSampleFailedError,
  WarehouseSourceDiscoveryFailedError,
  WarehouseSourcePublicationChangedError,
  type WarehouseSourceDataSampleProbeResult,
  type WarehouseSourceDataSampleProbeTarget,
} from '../../application/ports/warehouseSourceImport.js';
import {
  authorizePostgresSourceObject,
  quotePostgresIdentifier,
  type RelationalSourceObjectId,
} from '../postgres/postgresAuthorizedSourceObject.js';
import { serializePostgresSampleCell } from '../postgres/postgresDataSampleSerialization.js';
import { postgresFieldTypeNames } from '../postgres/postgresFieldTypeNames.js';

const SOURCE_DATA_SAMPLE_TIMEOUT_MS = 3000;

export function postgresSampleError(error: unknown): Error {
  if (error instanceof SourceObjectNotFoundError) return error;
  if (error instanceof WarehouseSourcePublicationChangedError) return error;
  if (error instanceof WarehouseSourceDiscoveryFailedError) return error;
  return new WarehouseSourceDataSampleFailedError();
}

export async function samplePostgresRelation(
  client: Pick<Client, 'query'>,
  input: WarehouseSourceDataSampleProbeTarget,
  locator: RelationalSourceObjectId,
  now: () => Date
): Promise<WarehouseSourceDataSampleProbeResult> {
  await client.query('begin transaction isolation level repeatable read read only');
  try {
    await client.query(`set local statement_timeout = '${SOURCE_DATA_SAMPLE_TIMEOUT_MS}ms'`);
    await authorizePostgresSourceObject(
      client,
      locator,
      input.objectId,
      input.expectedPublicationToken
    );
    const sample = await querySample(client, locator, input.limit);
    await client.query('commit');
    return { ...sample, queriedAt: now().toISOString(), navigation: 'bounded-first-page' };
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  }
}

async function querySample(
  client: Pick<Client, 'query'>,
  locator: RelationalSourceObjectId,
  limit: number
) {
  const table = `${quotePostgresIdentifier(locator.schema)}.${quotePostgresIdentifier(locator.name)}`;
  const result = await client.query<Record<string, unknown>>(
    `select * from ${table} limit ${limit + 1}`
  );
  const fields = result.fields ?? [];
  const types = await postgresFieldTypeNames(client, fields);
  const visibleRows = result.rows.slice(0, limit);
  return {
    columns: fields.map((field, index) => ({
      name: field.name,
      type: types[index]!,
      nullable: true,
    })),
    rows: visibleRows.map((row) => ({
      values: fields.map((field) => serializePostgresSampleCell(row[field.name])),
    })),
    truncated: result.rows.length > limit,
  };
}
