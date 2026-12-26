/** Publish one instance using a different authorized physical Read, then verify the actual table. */
import { createRequire } from 'node:module';

import { PostgresDvtPublicationCapability } from '@dvt/adapter-postgres';
import {
  projectWorkspaceNodeInstanceEdges,
  parseExecutionSelection,
  resolveDvtPostgresPublication,
} from '@dvt/contracts';
import { PlannerFacade } from '@dvt/planner';
import { Client } from 'pg';
import { describe, expect, it } from 'vitest';

import { instanceDraft, sharedDraft } from '../fixtures/dvtInstancePublicationDraft.js';
import { publicationHarness } from '../fixtures/dvtProjectionPublicationHarness.js';

const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../scripts/disposable-postgres-database.cjs'
) as {
  allocateDisposablePostgresDatabase(
    url: string,
    label: string
  ): Promise<{ url: string; dispose(): Promise<void> }>;
};
const databaseUrl = process.env['DVT_PG_URL'] ?? process.env['DATABASE_URL'];

type PublicationInput = Parameters<PostgresDvtPublicationCapability['publish']>[0];
async function instancePublication(): Promise<PublicationInput> {
  const saved = instanceDraft(await sharedDraft(), 'tf');
  const draft = { ...saved, edges: projectWorkspaceNodeInstanceEdges(saved.nodes, saved.edges) };
  const selection = parseExecutionSelection({ mode: 'upstream', nodeIds: ['tf'] });
  const scope = new PlannerFacade().deriveExecutableSubgraph({ draft, selection });
  expect(scope.nodeIds).toEqual(['source-tf', 'tf']);
  const h = publicationHarness(draft, false, scope);
  const { workload } = await h.execute();
  if (workload.executionIntent !== 'run') throw new Error('Expected publication');
  const { target } = resolveDvtPostgresPublication(workload);
  const sql = Buffer.from(h.publish.mock.calls[0]![0].bytes).toString('utf8');
  expect(sql).toContain('canarias.ventas_tf');
  expect(sql).not.toContain('ventas_tenerife');
  expect(workload.targetProjection.sourceSchemas).toMatchObject([
    { schema: 'canarias', table: 'ventas_tf' },
  ]);
  expect(sql).not.toContain('raw.orders');
  return {
    sql,
    target,
    expectedSchemaDigestSha256: workload.targetProjection.schemaDigestSha256,
    sourceSchemas: workload.targetProjection.sourceSchemas,
    sourcePublications: [],
    publicationToken: workload.targetProjection.artifact.sha256,
    expectedPredecessorToken: null,
  };
}

describe.runIf(databaseUrl)('Raven Flow instance publication', () => {
  it('uses the mapped input for one PostgreSQL output and preserves the original rows', async () => {
    const request = await instancePublication();
    const lease = await allocateDisposablePostgresDatabase(databaseUrl!, 'flow');
    const client = new Client({ connectionString: lease.url });
    const publisher = new PostgresDvtPublicationCapability({ connectionString: lease.url });
    try {
      await client.connect();
      await client.query(`CREATE SCHEMA raw; CREATE SCHEMA canarias; CREATE SCHEMA analytics;
      CREATE TABLE raw.orders(id_tienda integer NOT NULL, fecha date NOT NULL, importe numeric(12,2) NOT NULL);
      CREATE TABLE canarias.ventas_tf(id_tienda integer NOT NULL, fecha date NOT NULL, total numeric(12,2) NOT NULL);
      INSERT INTO raw.orders VALUES(1,'2026-12-01',99);
      INSERT INTO canarias.ventas_tf VALUES(2,'2026-12-02',4.70),(2,'2026-12-02',4.70)`);
      expect((await client.query(request.sql)).rows).toHaveLength(2);
      expect(await publisher.publish(request)).toMatchObject({ rowsWritten: 2 });
      expect(
        (await client.query("SELECT to_regclass('analytics.result') AS original")).rows
      ).toEqual([{ original: null }]);
      const schema = await client.query(
        'SELECT id_tienda,fecha,importe FROM analytics.normalizada_tf LIMIT 0'
      );
      expect(schema.fields.map((field) => field.dataTypeID)).toEqual([23, 1082, 1700]);
      const result = await client.query(
        'SELECT id_tienda,fecha::text,importe FROM analytics.normalizada_tf'
      );
      expect(result.rows).toEqual(
        Array(2).fill({ id_tienda: 2, fecha: '2026-12-02', importe: '4.70' })
      );
      expect((await client.query('SELECT importe FROM raw.orders')).rows).toEqual([
        { importe: '99.00' },
      ]);
    } finally {
      await publisher.close();
      await client.end();
      await lease.dispose();
    }
  });
});
