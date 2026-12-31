/** Own the only connection and repeatable read snapshot used by an explicit A/B campaign. */
import { performance } from 'node:perf_hooks';

import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import { POSTGRES_PREVIEW_PROTOCOL, postgresPreviewSequence } from '@dvt/contracts';
import { Client } from 'pg';

import {
  ExperimentUnavailable,
  type IPostgresExperimentProbe,
  type IPreviewMeasurementObserver,
  type PreviewMeasurementInput,
} from '../../../application/ports/canvasPostgresExperiment.js';
import { assertPostgresWarehouseDatabase } from '../../warehouseSourceImport/assertPostgresWarehouseDatabase.js';
import { sampleSql } from '../postgresPreviewSql.js';

import { failureOutcome, MeasurementTimeout, measurePage } from './measurement.js';
import { inspectSnapshot } from './snapshot.js';

const { statementTimeoutMs, budgetMs } = POSTGRES_PREVIEW_PROTOCOL;
type Outcome = Awaited<ReturnType<IPostgresExperimentProbe['measure']>>;

async function runPreview(
  client: Client,
  input: PreviewMeasurementInput,
  observer: IPreviewMeasurementObserver
): Promise<Outcome> {
  const start = performance.now();
  function requireTime(statements: number): void {
    if (performance.now() - start + statements * statementTimeoutMs > budgetMs)
      throw new MeasurementTimeout();
  }
  await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await client.query('SET LOCAL search_path = pg_catalog');
  await client.query(`SET LOCAL statement_timeout = ${statementTimeoutMs}`);
  await assertPostgresWarehouseDatabase(client, input.database);
  const snapshot = await inspectSnapshot(client, input, requireTime);
  await observer.observe(snapshot);
  if (snapshot.equivalence !== 'equal') return 'different';
  for (const step of postgresPreviewSequence) {
    requireTime(1);
    const attempt = await measurePage(client, input, step);
    await observer.record(attempt);
    if (attempt.status !== 'ok') return attempt.status;
  }
  return 'completed';
}

export class PostgresExperimentProbe implements IPostgresExperimentProbe {
  readonly statement = sampleSql;

  constructor(private readonly credentials: IPostgresCredentialBindingResolver) {}

  async measure(
    input: PreviewMeasurementInput,
    observer: IPreviewMeasurementObserver
  ): Promise<Outcome> {
    const connectionString = await this.credentials.resolveCredential(input.credentialRef);
    if (!connectionString?.trim()) return 'failed';
    const client = new Client({
      connectionString,
      statement_timeout: statementTimeoutMs,
      connectionTimeoutMillis: statementTimeoutMs,
      query_timeout: statementTimeoutMs + 1000,
    });
    // An idle client can emit an error while the journal is being persisted.
    // Close it so the next attempt records a failed query on this same snapshot.
    client.on('error', () => {
      void client.end().catch(() => undefined);
    });
    try {
      await client.connect();
      return await runPreview(client, input, observer);
    } catch (error) {
      if (error instanceof ExperimentUnavailable) throw error;
      return failureOutcome(error);
    } finally {
      await client.end().catch(() => undefined);
    }
  }
}
