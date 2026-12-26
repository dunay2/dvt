/** Prove both self-join forms from a worksheet proposal through stable PostgreSQL publication. */
import { createRequire } from 'node:module';

import { PostgresDvtPublicationCapability } from '@dvt/adapter-postgres';
import { resolveDvtPostgresPublication } from '@dvt/contracts';
import { Client } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { worksheetCanvasHarness } from '../application/services/worksheetCanvasModel.fixtures.js';
import { publicationHarness } from '../fixtures/dvtProjectionPublicationHarness.js';

type DatabaseLease = { readonly url: string; dispose(): Promise<void> };
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../scripts/disposable-postgres-database.cjs'
) as {
  allocateDisposablePostgresDatabase(url: string, label: string): Promise<DatabaseLease>;
};
const databaseUrl = process.env['DVT_PG_URL'] ?? process.env['DATABASE_URL'];

describe.runIf(databaseUrl)('Worksheet self-join publication', () => {
  let lease: DatabaseLease;
  let client: Client;
  let publisher: PostgresDvtPublicationCapability;

  beforeEach(async () => {
    lease = await allocateDisposablePostgresDatabase(databaseUrl!, 'self_join');
    client = new Client({ connectionString: lease.url });
    await client.connect();
    publisher = new PostgresDvtPublicationCapability({ connectionString: lease.url });
    await client.query('CREATE SCHEMA raw; CREATE SCHEMA analytics');
    await client.query('CREATE TABLE raw.orders (order_id bigint NOT NULL)');
    await client.query(`INSERT INTO raw.orders
      SELECT key FROM generate_series(1,6) AS key
      CROSS JOIN LATERAL generate_series(1,8 + 8*(key%2))`);
  });

  afterEach(async () => {
    await publisher?.close();
    await client?.end();
    await lease?.dispose();
  });

  it.each([
    ['shared CTE', 'WITH base AS (SELECT order_id FROM raw.orders) ', 'base'],
    ['direct', '', 'raw.orders'],
  ])('projects the same 960 pairs for a %s self join', async (_, prefix, source) => {
    const h = worksheetCanvasHarness();
    const page = h.physical.page;
    if (page.kind !== 'object-page') throw new Error('Expected catalog metadata');
    page.objects[0]!.columns = [{ name: 'order_id', type: 'bigint', nullable: false }];
    const sql = `${prefix}SELECT count(*) AS pares FROM ${source} a JOIN ${source} b ON a.order_id = b.order_id`;
    const proposal = await h.query.execute({ ...h.input, sql }, h.context);
    if (proposal.status !== 'valid') throw new Error(JSON.stringify(proposal));
    const harness = publicationHarness(proposal.draft, true);
    const { workload } = await harness.execute();
    if (workload.executionIntent !== 'run') throw new Error('Expected publication');
    const { target } = resolveDvtPostgresPublication(workload);
    const request = {
      sql: Buffer.from(harness.publish.mock.calls[0]![0].bytes).toString('utf8'),
      target,
      expectedSchemaDigestSha256: workload.targetProjection.schemaDigestSha256,
      sourceSchemas: workload.targetProjection.sourceSchemas,
      sourcePublications: [],
      publicationToken: workload.targetProjection.artifact.sha256,
      expectedPredecessorToken: null,
    };
    const expected = await client.query(sql);
    expect(expected.rows).toEqual([{ pares: '960' }]);
    expect(await publisher.publish(request)).toMatchObject({ rowsWritten: 1 });
    expect((await client.query('SELECT * FROM analytics.result')).rows).toEqual(expected.rows);
    expect(await publisher.publish(request)).toMatchObject({
      rowsWritten: 0,
      publicationOutcome: 'verified-existing',
    });
  });
});
