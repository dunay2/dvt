import { createRequire } from 'node:module';
import { URL } from 'node:url';

import { Client } from 'pg';
import { describe, expect, it } from 'vitest';

import { loadPostgresColumnsFromDataPlane } from '../../../src/infrastructure/warehouseSourceImport/postgresCatalogColumns.js';
import { WorkspaceWarehouseConnectionProbe } from '../../../src/infrastructure/warehouseSourceImport/WorkspaceWarehouseConnectionProbe.js';

type Lease = Readonly<{ url: string; dispose(): Promise<void> }>;
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../../scripts/disposable-postgres-database.cjs'
) as { allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease> };
const adminUrl = process.env['DVT_PG_URL'];

describe.skipIf(adminUrl === undefined)('Native PostgreSQL source type evidence', () => {
  it('retains the same type modifiers in column discovery and row-description fallback', async () => {
    const lease = await allocateDisposablePostgresDatabase(adminUrl!, 'source_native_types');
    const client = new Client({ connectionString: lease.url });
    try {
      await client.connect();
      await client.query(
        'CREATE TABLE sales (id integer, day date, amount numeric(10,2), class char(2), recorded timestamptz(3), unbounded pg_catalog.bpchar)'
      );
      const target = {
        connectionId: 'native',
        type: 'postgres' as const,
        credentialRef: 'proof',
        database: new URL(lease.url).pathname.slice(1),
        scope: { tenantId: 'proof', projectId: 'proof', environmentId: 'dev' },
      };
      const probe = new WorkspaceWarehouseConnectionProbe({
        credentialResolver: { resolveCredential: async () => lease.url },
        now: () => new Date(),
      });
      const page = await probe.listSourceObjectCatalog(target, {
        kind: 'name-search',
        name: 'sales',
        limit: 1,
      });
      if (page.kind !== 'object-page') throw new Error('Expected the sales relation.');
      const fallback = await loadPostgresColumnsFromDataPlane(client, {
        table_schema: 'public',
        table_name: 'sales',
      });
      expect(fallback.map(({ type }) => type)).toEqual([
        'integer',
        'date',
        'numeric(10,2)',
        'character(2)',
        'timestamp(3) with time zone',
        'bpchar',
      ]);
      expect(page.objects[0]?.columns).toEqual(fallback);
    } finally {
      await client.end();
      await lease.dispose();
    }
  });
});
