/**
 * Owned concern: close one native PostgreSQL cursor, transaction and client on every exit path.
 * @baseline #3394: successful source closure is required before any later READY promotion.
 * @decision Scoped resource bracket; preserve read-only setup and fail closed on cleanup errors.
 * @consequence This is not a cross-database transaction or an application acquisition policy.
 */
import { Client } from 'pg';
import Cursor from 'pg-cursor';

import { assertPostgresWarehouseDatabase } from '../warehouseSourceImport/assertPostgresWarehouseDatabase.js';

import { PostgresDatasetReadError } from './PostgresRemoteDatasetCursor.js';
import { readPostgresCursorBatch, type NativeBatch } from './readPostgresCursorBatch.js';

export const POSTGRES_RAW_TEXT_TYPES = Object.freeze({
  getTypeParser: () => (value: string) => value,
});
type ReadSession = Readonly<{
  client: Pick<Client, 'query'>;
  assertHealthy(): void;
  openCursor(text: string): (maxRows: number) => Promise<NativeBatch>;
}>;
type SessionInput = Readonly<{ connectionString: string; database: string; timeoutMs: number }>;
type ReadOutcome<T> = Readonly<{ ok: true; value: T }> | Readonly<{ ok: false; error: unknown }>;
type ReadResources = {
  client: Client;
  cursor?: Cursor<unknown[]>;
  transaction: boolean;
  disconnected: boolean;
};

async function closeReadResources(resources: ReadResources, commit: boolean): Promise<boolean> {
  const { client, cursor, transaction } = resources;
  let closed = true;
  if (cursor && !resources.disconnected) {
    try {
      await cursor.close();
    } catch {
      closed = false;
    }
  }
  if (transaction && !resources.disconnected) {
    try {
      await client.query(commit && closed ? 'COMMIT' : 'ROLLBACK');
    } catch {
      closed = false;
    }
  }
  try {
    await client.end();
    return closed;
  } catch {
    return false;
  }
}

function createReadSession(resources: ReadResources): ReadSession {
  const { client } = resources;
  const assertHealthy = () => {
    if (resources.disconnected) throw new PostgresDatasetReadError('PROVIDER_FAILED');
  };
  return Object.freeze({
    client,
    assertHealthy,
    openCursor(text: string) {
      assertHealthy();
      if (resources.cursor) throw new PostgresDatasetReadError('READ_IN_PROGRESS');
      const cursor = client.query(
        new Cursor<unknown[]>(text, [], { rowMode: 'array', types: POSTGRES_RAW_TEXT_TYPES })
      );
      resources.cursor = cursor;
      return (maxRows: number) =>
        postgresReadOperation(() => readPostgresCursorBatch(cursor, maxRows));
    },
  });
}

/** Never resolve the callback result before native close, transaction end and client end. */
export async function withPostgresReadSession<T>(
  input: SessionInput,
  consume: (session: ReadSession) => Promise<T>
): Promise<T> {
  const { connectionString, database, timeoutMs } = input;
  const client = await postgresReadOperation(
    async () =>
      new Client({
        connectionString,
        application_name: 'dvt-local-capture',
        connectionTimeoutMillis: Math.min(timeoutMs, 5000),
      })
  );
  const resources: ReadResources = { client, transaction: false, disconnected: false };
  let outcome: ReadOutcome<T>;
  const onError = () => {
    resources.disconnected = true;
  };
  client.on('error', onError);
  try {
    await postgresReadOperation(() => client.connect());
    await postgresReadOperation(() => assertPostgresWarehouseDatabase(client, database));
    await postgresReadOperation(() =>
      client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    );
    resources.transaction = true;
    await postgresReadOperation(() =>
      client.query(
        `SET LOCAL statement_timeout = '${Math.min(timeoutMs, 5000)}ms';
       SET LOCAL DateStyle = 'ISO, YMD';
       SET LOCAL lock_timeout = '${Math.min(timeoutMs, 5000)}ms';
       SET LOCAL idle_in_transaction_session_timeout = '${timeoutMs}ms'`
      )
    );
    outcome = { ok: true, value: await consume(createReadSession(resources)) };
  } catch (error) {
    outcome = { ok: false, error };
  }
  const closed = await closeReadResources(resources, outcome.ok);
  client.removeListener('error', onError);
  if (!closed) throw new PostgresDatasetReadError('CLEANUP_FAILED');
  if (!outcome.ok) throw outcome.error;
  if (resources.disconnected) throw new PostgresDatasetReadError('CLEANUP_FAILED');
  return outcome.value;
}

/** Provider messages may contain credentials, SQL or values; expose only the existing typed code. */
export async function postgresReadOperation<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    const code =
      error !== null && typeof error === 'object' && 'code' in error ? error.code : undefined;
    throw new PostgresDatasetReadError(code === '57014' ? 'READ_TIMEOUT' : 'PROVIDER_FAILED');
  }
}
