import { createRequire } from 'node:module';
import { URL } from 'node:url';

import { Client } from 'pg';
import { describe, expect, it } from 'vitest';

import { PostgresDbtModelOutputTypes } from '../../../src/infrastructure/postgres/PostgresDbtModelOutputTypes.js';

type Lease = Readonly<{ url: string; dispose(): Promise<void> }>;
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../../scripts/disposable-postgres-database.cjs'
) as { allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease> };
const adminUrl = process.env['DVT_PG_URL'];

describe.skipIf(adminUrl === undefined)('dbt Model output type evidence from PostgreSQL', () => {
  it('describes the compiled output without fetching rows or inferring types from source names', async () => {
    const lease = await allocateDisposablePostgresDatabase(adminUrl!, 'dbt_output_types');
    const setup = new Client({ connectionString: lease.url });
    try {
      await setup.connect();
      await setup.query('CREATE TABLE orders (amount numeric(12,2), total numeric, n integer)');
      await setup.query('INSERT INTO orders VALUES (0, 0, 0)');
      const reader = new PostgresDbtModelOutputTypes({ resolveCredential: async () => lease.url });
      const target = { database: new URL(lease.url).pathname.slice(1), credentialRef: 'test' };
      const result = await reader.describe(
        target,
        [
          'SELECT amount AS renamed, total, amount + amount AS calculated, n,',
          'amount AS duplicate, n AS duplicate, 1 / n AS must_not_execute,',
          'amount::numeric(39,2) AS wide, amount::numeric(4,-2) AS rounded',
          'FROM orders',
        ].join(' ')
      );
      expect(Object.fromEntries(result)).toEqual({
        renamed: 'numeric(12,2)',
        total: 'numeric',
        calculated: 'numeric',
        n: 'integer',
        must_not_execute: 'integer',
        wide: 'numeric(39,2)',
        rounded: 'numeric(4,-2)',
      });
    } finally {
      await setup.end();
      await lease.dispose();
    }
  });
});
