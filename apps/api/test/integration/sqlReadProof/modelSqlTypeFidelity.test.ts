import { createRequire } from 'node:module';
import { URL } from 'node:url';

import {
  ConnectedSourceRefSchema,
  decodeDvtSubstraitPlanV1,
  WORKSPACE_GRAPH_DRAFT_INITIAL_REVISION,
  type DvtSubstraitSemanticDocumentV1,
} from '@dvt/contracts';
import { projectSubstraitToPostgresSql } from '@dvt/postgres-projection';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PostgresCanvasAuthoringAuthorityStore } from '../../../src/infrastructure/canvasAuthoringAuthority/PostgresCanvasAuthoringAuthorityStore.js';
import { PostgresCanvasTransformDataSampleProbe } from '../../../src/infrastructure/postgres/PostgresCanvasTransformDataSampleProbe.js';
import { WorkspaceWarehouseConnectionProbe } from '../../../src/infrastructure/warehouseSourceImport/WorkspaceWarehouseConnectionProbe.js';
import { PostgresWorkspaceGraphDraftStore } from '../../../src/infrastructure/workspaceGraphDraft/PostgresWorkspaceGraphDraftStore.js';
import {
  modelSqlHarness,
  sqlAuth,
  sqlTarget,
} from '../../application/services/canvasModelSql.fixtures.js';
import {
  proposeSql,
  retainModel,
} from '../../application/services/canvasModelSqlRetainedDbt.fixtures.js';

import { readModelSqlDraft, saveModelSqlDraft } from './modelSqlPersistence.fixtures.js';
import { comparePostgresSql } from './oracle.js';

type Lease = { url: string; dispose(): Promise<void> };
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../../scripts/disposable-postgres-database.cjs'
) as {
  allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease>;
};
const adminUrl = process.env['DVT_PG_URL'];
const ordered =
  'SELECT id, day, price, recorded FROM sales WHERE price IS NOT NULL ORDER BY day DESC NULLS LAST, id';

function nativeOptions(
  lease: Lease
): ConstructorParameters<typeof PostgresCanvasTransformDataSampleProbe>[0] {
  return {
    credentialResolver: { resolveCredential: async () => lease.url },
    now: () => new Date(),
  };
}

async function discoverSales(lease: Lease): Promise<ReturnType<typeof modelSqlHarness>> {
  const h = modelSqlHarness();
  const source = h.draft.nodes.find((node) => node.id === 'source-client')!;
  const { connectionRef } = ConnectedSourceRefSchema.parse(source.metadata?.connectedSourceRef);
  const page = await new WorkspaceWarehouseConnectionProbe(
    nativeOptions(lease)
  ).listSourceObjectCatalog(
    {
      type: 'postgres',
      database: new URL(lease.url).pathname.slice(1),
      credentialRef: 'proof',
      connectionId: connectionRef.connectionId,
      scope: h.record.scope,
    },
    { kind: 'name-search', name: 'sales', limit: 1 }
  );
  if (page.kind !== 'object-page') throw new Error('Expected sales in the PostgreSQL catalog');
  const [sales] = page.objects;
  expect(sales!.columns?.map(({ type }) => type)).toEqual([
    'integer',
    'date',
    'numeric(10,2)',
    'timestamp(6) without time zone',
  ]);
  source.name = 'sales';
  source.metadata = {
    schema: 'public',
    tableName: 'sales',
    columns: sales!.columns,
    connectedSourceRef: {
      schemaVersion: 'connected-source-ref.v1',
      connectionRef,
      sourceObjectId: sales!.objectId,
    },
  };
  return h;
}

async function saveAndRecompile(
  store: PostgresWorkspaceGraphDraftStore,
  h: ReturnType<typeof modelSqlHarness>
): Promise<DvtSubstraitSemanticDocumentV1> {
  const proposed = await proposeSql(h, ordered);
  retainModel(
    h.draft.nodes.find((node) => node.id === sqlTarget.transformNodeId)!,
    proposed
  );
  const revision = await saveModelSqlDraft(store, h, WORKSPACE_GRAPH_DRAFT_INITIAL_REVISION);
  const persisted = await store.read(h.record.scope);
  expect(persisted?.draftPayload).toMatchObject({
    nodes: expect.arrayContaining([
      expect.objectContaining({
        id: sqlTarget.transformNodeId,
        metadata: expect.objectContaining({
          transformAuthoring: expect.objectContaining({ semanticDocument: proposed }),
        }),
      }),
    ]),
  });
  const reopened = modelSqlHarness();
  readModelSqlDraft(store, reopened);
  const context = await reopened.query.execute(sqlTarget, sqlAuth);
  expect(context).toMatchObject({
    draftRevision: revision,
    semanticPlanSha256: proposed.semanticPlan.sha256,
    diagnostics: [],
  });
  if (!context.sql) throw new Error('Expected the saved Model SQL.');
  const copy = await proposeSql(reopened, context.sql);
  const read = proposed.sidecar.relations.find((relation) => relation.sourceRef);
  if (!read) throw new Error('Expected the persisted Source binding.');
  const readFields = proposed.sidecar.fields.filter(
    (field) => field.relationId === read.relationId
  );
  expect(readFields).toHaveLength(4);
  expect(copy.sidecar.relations.find((relation) => relation.sourceRef)).toEqual(read);
  expect(copy.sidecar.fields.filter((field) => field.relationId === read.relationId)).toEqual(
    readFields
  );
  return copy;
}

describe.skipIf(adminUrl === undefined)('Current Model SQL type fidelity on PostgreSQL', () => {
  let lease: Lease;
  let pool: Pool;
  let store: PostgresWorkspaceGraphDraftStore;

  beforeAll(async () => {
    lease = await allocateDisposablePostgresDatabase(adminUrl!, 'model_types');
    pool = new Pool({ connectionString: lease.url });
    const storeConfig = { pool, schema: 'drafts' };
    store = new PostgresWorkspaceGraphDraftStore(storeConfig);
    await store.migrate();
    await new PostgresCanvasAuthoringAuthorityStore(storeConfig).migrate();
    await pool.query(`
        CREATE TABLE sales (id integer PRIMARY KEY, day date, price numeric(10,2), recorded timestamp(6) without time zone);
        INSERT INTO sales VALUES
          (1, NULL, 0.00, NULL),
          (2, '2024-02-29', 99999999.99, '2024-02-29 23:59:59.123456'),
          (3, '2000-01-01', -99999999.99, '2000-01-01 00:00:00.000001'),
          (4, '2025-01-01', NULL, NULL)
      `);
  });

  afterAll(async () => {
    try {
      await pool?.end();
    } finally {
      await lease?.dispose();
    }
  });

  it('detects an inverse order at one microsecond even when the row bag matches', async () => {
    const values =
      "(VALUES (timestamp '2000-01-01 00:00:00.000001'), (timestamp '2000-01-01 00:00:00.000002')) AS dates(recorded)";
    expect(
      await comparePostgresSql(
        pool,
        `SELECT recorded FROM ${values} ORDER BY recorded ASC`,
        `SELECT recorded FROM ${values} ORDER BY recorded DESC`,
        true
      )
    ).toEqual({ equivalent: false, reason: 'order', differences: 0 });
  });

  it('round-trips the minimum int4 literal through the native SQL parser', async () => {
    const h = await discoverSales(lease);
    const sql = 'SELECT id FROM sales WHERE id >= -2147483648';
    const proposed = await proposeSql(h, sql);
    const projection = await projectSubstraitToPostgresSql({
      plan: decodeDvtSubstraitPlanV1(proposed),
      sidecar: proposed.sidecar,
    });
    expect(await comparePostgresSql(pool, sql, projection.sql)).toMatchObject({ equivalent: true });
  });

  it('validates, saves, reopens and executes an ordered model with exact temporal and numeric values', async () => {
    const h = await discoverSales(lease);
    const copy = await saveAndRecompile(store, h);
    const projection = await projectSubstraitToPostgresSql({
      plan: decodeDvtSubstraitPlanV1(copy),
      sidecar: copy.sidecar,
    });
    expect(await comparePostgresSql(pool, ordered, projection.sql, true)).toEqual({
      equivalent: true,
      reason: 'equal',
      differences: 0,
    });
    const sample = await new PostgresCanvasTransformDataSampleProbe(
      nativeOptions(lease)
    ).previewTransformRows({
      type: 'postgres',
      database: new URL(lease.url).pathname.slice(1),
      credentialRef: 'proof',
      sql: projection.sql,
      limit: 10,
      ...(projection.orderBy && { orderBy: projection.orderBy }),
    });
    expect(sample.columns.map(({ type }) => type)).toEqual([
      'integer',
      'date',
      'numeric(10,2)',
      'timestamp(6) without time zone',
    ]);
    expect(sample.rows.map(({ values }) => values)).toEqual([
      ['2', '2024-02-29', '99999999.99', '2024-02-29 23:59:59.123456'],
      ['3', '2000-01-01', '-99999999.99', '2000-01-01 00:00:00.000001'],
      ['1', null, '0.00', null],
    ]);
  });
});
