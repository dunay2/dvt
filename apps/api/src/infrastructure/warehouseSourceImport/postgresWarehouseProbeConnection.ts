import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import { Client } from 'pg';

import {
  WarehouseSourceDiscoveryFailedError,
  type WarehouseConnectionCatalogEntry,
  type TestWarehouseConnectionResult,
} from '../../application/ports/warehouseSourceImport.js';

import { assertPostgresWarehouseDatabase } from './assertPostgresWarehouseDatabase.js';
import { countCatalogRelations } from './postgresCatalogQueries.js';

export async function requireProbeCredential(
  resolver: IPostgresCredentialBindingResolver,
  ref: string
): Promise<string> {
  const credential = await resolver.resolveCredential(ref);
  if (!credential?.trim())
    throw new WarehouseSourceDiscoveryFailedError(
      'invalid_credentials',
      'Credential reference could not be resolved.'
    );
  return credential;
}
type ProbeFailure = {
  ok: false;
  reason: 'invalid_credentials' | 'connection_failed';
  message: string;
};
export async function withProbeConnection<T>(
  resolver: IPostgresCredentialBindingResolver,
  credentialRef: string,
  database: string,
  query: (client: Client) => Promise<T>
): Promise<({ ok: true } & T) | ProbeFailure> {
  const connectionString = await resolver.resolveCredential(credentialRef);
  if (!connectionString?.trim())
    return {
      ok: false,
      reason: 'invalid_credentials',
      message: 'Credential reference could not be resolved.',
    };
  const client = new Client({ connectionString });
  try {
    const result = await withWarehouseClient(client, database, () => query(client));
    return { ok: true, ...result };
  } catch (error) {
    return {
      ok: false,
      reason: classifyPostgresProbeFailure(error),
      message:
        error instanceof WarehouseSourceDiscoveryFailedError
          ? error.message
          : 'Warehouse connection test failed.',
    };
  }
}
export function discoveryError(error: unknown): WarehouseSourceDiscoveryFailedError {
  if (error instanceof WarehouseSourceDiscoveryFailedError) return error;
  return new WarehouseSourceDiscoveryFailedError(
    classifyPostgresProbeFailure(error),
    'Warehouse source discovery failed.'
  );
}
export async function withWarehouseClient<T>(
  client: Client,
  database: string,
  query: () => Promise<T>
): Promise<T> {
  try {
    await client.connect();
    await assertPostgresWarehouseDatabase(client, database);
    return await query();
  } finally {
    await client.end().catch(() => undefined);
  }
}
function classifyPostgresProbeFailure(error: unknown): 'invalid_credentials' | 'connection_failed' {
  return isPgAuthError(error) ||
    (error instanceof WarehouseSourceDiscoveryFailedError && error.reason === 'invalid_credentials')
    ? 'invalid_credentials'
    : 'connection_failed';
}

function isPgAuthError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { readonly code?: unknown }).code === '28P01'
  );
}

export function isPostgresPermissionError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const code = 'code' in error ? (error as { readonly code?: unknown }).code : undefined;
  if (code === '42501') {
    return true;
  }
  const message =
    'message' in error ? (error as { readonly message?: unknown }).message : undefined;
  return typeof message === 'string' && /permission denied/i.test(message);
}

export async function testWarehouseConnection(
  input: WarehouseConnectionCatalogEntry,
  resolver: IPostgresCredentialBindingResolver,
  now: () => Date
): Promise<TestWarehouseConnectionResult> {
  function failed(
    connectionId: string,
    reason: 'invalid_credentials' | 'unsupported_adapter' | 'connection_failed',
    message: string
  ): TestWarehouseConnectionResult {
    return {
      connectionId,
      status: 'failed',
      reason,
      message,
      checkedAt: now().toISOString(),
    };
  }

  if (input.type !== 'postgres') {
    return failed(input.id, 'unsupported_adapter', `Unsupported warehouse adapter: ${input.type}`);
  }
  if (input.credentialRef === undefined) {
    return failed(input.id, 'invalid_credentials', 'Credential reference is missing.');
  }

  const connection = await withProbeConnection(
    resolver,
    input.credentialRef,
    input.database,
    countCatalogRelations
  );
  if (!connection.ok) {
    return failed(input.id, connection.reason, connection.message);
  }

  return {
    connectionId: input.id,
    status: 'passed',
    checkedAt: now().toISOString(),
    objectCount: connection.objectCount,
  };
}
