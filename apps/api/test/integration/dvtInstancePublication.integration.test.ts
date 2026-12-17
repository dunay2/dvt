/** Publish one instance using a different authorized physical Read, then verify the actual table. */
import { createRequire } from 'node:module';

import { PostgresDvtPublicationCapability } from '@dvt/adapter-postgres';
import {
  ConnectedSourceRefSchema,
  WorkspaceGraphAuthoringDraftSchema,
  projectWorkspaceNodeInstanceEdges,
  parseExecutionSelection,
  resolveDvtPostgresPublication,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { PlannerFacade } from '@dvt/planner';
import { Client } from 'pg';
import { describe, expect, it } from 'vitest';

import { worksheetCanvasHarness } from '../application/services/worksheetCanvasModel.fixtures.js';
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

const columns = [
  { name: 'id_tienda', type: 'integer', nullable: false },
  { name: 'fecha', type: 'date', nullable: false },
  { name: 'importe', type: 'numeric(12,2)', nullable: false },
];

async function sharedDraft(): Promise<WorkspaceGraphAuthoringDraft> {
  const h = worksheetCanvasHarness();
  const page = h.physical.page;
  if (page.kind !== 'object-page') throw new Error('Expected physical catalog');
  page.objects[0]!.columns = columns;
  const sql = 'SELECT id_tienda, fecha, importe FROM raw.orders';
  const proposal = await h.query.execute({ ...h.input, sql }, h.context);
  if (proposal.status !== 'valid') throw new Error(JSON.stringify(proposal));
  return publicationHarness(proposal.draft, true).input.draft;
}

function instanceDraft(draft: WorkspaceGraphAuthoringDraft): WorkspaceGraphAuthoringDraft {
  const original = draft.nodes.find((n) => n.role === 'input')!;
  const definition = draft.nodes.find((n) => n.role === 'transform')!;
  const ref = ConnectedSourceRefSchema.parse(original.metadata?.['connectedSourceRef']);
  const table = {
    ...original,
    id: 'source-tf',
    name: 'ventas_tf',
    metadata: {
      ...original.metadata,
      schema: 'canarias',
      tableName: 'ventas_tenerife',
      tableIdentifier: 'ventas_tf',
      connectedSourceRef: { ...ref, sourceObjectId: 'canarias.ventas_tf' },
      columns: columns.map((c) => (c.name === 'importe' ? { ...c, name: 'total' } : c)),
    },
  };
  const instance = {
    id: 'tf',
    name: 'Ventas TF',
    pluginId: definition.pluginId,
    kind: definition.kind,
    role: definition.role,
    status: definition.status,
    tags: [],
    definitionId: definition.id,
    instancePublication: {
      materialized: 'table' as const,
      resultTarget: {
        schemaVersion: 'dvt-transform-result-target.v1' as const,
        connectionRef: { ...ref.connectionRef, provider: 'postgres' as const },
        schema: 'analytics',
        relation: 'normalizada_tf',
      },
    },
    instanceSource: { nodeId: table.id, columns: { importe: 'total' } },
  };
  const nodes = [...draft.nodes, table, instance];
  const saved = WorkspaceGraphAuthoringDraftSchema.parse({
    ...draft,
    nodes,
    nodeIds: [...draft.nodeIds, table.id, instance.id],
    nodePositions: {
      ...draft.nodePositions,
      [table.id]: { x: 100, y: 300 },
      tf: { x: 400, y: 300 },
    },
  });
  return { ...saved, edges: projectWorkspaceNodeInstanceEdges(saved.nodes, saved.edges) };
}

type PublicationInput = Parameters<PostgresDvtPublicationCapability['publish']>[0];
async function instancePublication(): Promise<PublicationInput> {
  const draft = instanceDraft(await sharedDraft());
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
