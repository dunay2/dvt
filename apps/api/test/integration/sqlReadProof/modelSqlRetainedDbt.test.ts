import { createRequire } from 'node:module';
import { URL } from 'node:url';

import {
  readWorkspaceDbtModelReference,
  resolveWorkspaceNodeInstances,
  WORKSPACE_GRAPH_DRAFT_INITIAL_REVISION,
  WorkspaceGraphAuthoringDraftSchema,
} from '@dvt/contracts';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CompileCanvasModelSqlQuery } from '../../../src/application/services/compileCanvasModelSqlQuery.js';
import { PrepareCanvasSqlDraftProjection } from '../../../src/application/services/prepareCanvasSqlDraftProjection.js';
import { PreviewCanvasTransformRowsUseCase } from '../../../src/application/services/previewCanvasTransformRowsUseCase.js';
import { PostgresCanvasAuthoringAuthorityStore } from '../../../src/infrastructure/canvasAuthoringAuthority/PostgresCanvasAuthoringAuthorityStore.js';
import { PostgresCanvasTransformDataSampleProbe } from '../../../src/infrastructure/postgres/PostgresCanvasTransformDataSampleProbe.js';
import { PostgresDbtModelOutputTypes } from '../../../src/infrastructure/postgres/PostgresDbtModelOutputTypes.js';
import { PostgresWorkspaceGraphDraftStore } from '../../../src/infrastructure/workspaceGraphDraft/PostgresWorkspaceGraphDraftStore.js';
import { sqlAuth, sqlTarget } from '../../application/services/canvasModelSql.fixtures.js';
import {
  proposeSql,
  retainedDbtHarness,
  retainModel,
} from '../../application/services/canvasModelSqlRetainedDbt.fixtures.js';
import { worksheetRenewalHarness } from '../../application/services/worksheetCanvasModelRenewal.fixtures.js';

import { readModelSqlDraft, saveModelSqlDraft } from './modelSqlPersistence.fixtures.js';

type Lease = Readonly<{ url: string; dispose(): Promise<void> }>;
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../../scripts/disposable-postgres-database.cjs'
) as { allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease> };
const adminUrl = process.env['DVT_PG_URL'];
type Harness = ReturnType<typeof retainedDbtHarness>;

function reopenFile(store: PostgresWorkspaceGraphDraftStore, lease: Lease): Harness {
  const h = retainedDbtHarness();
  readModelSqlDraft(store, h);
  const database = new URL(lease.url).pathname.slice(1);
  const descriptor = new PostgresDbtModelOutputTypes({ resolveCredential: async () => lease.url });
  h.file.describeOutput.mockImplementation((target, sql) =>
    descriptor.describe({ ...target, database }, sql)
  );
  return h;
}

async function preview(h: Harness, lease: Lease, sql: string): Promise<void> {
  const { contextSha256, draftRevision } = await h.query.execute(sqlTarget, sqlAuth);
  const previewRows = new PreviewCanvasTransformRowsUseCase({
    projection: h.projection,
    sqlDraftProjection: new PrepareCanvasSqlDraftProjection(
      new CompileCanvasModelSqlQuery(h.query)
    ),
    connectionCatalog: {
      getConnection: async () => ({
        id: 'warehouse',
        name: 'Orders',
        type: 'postgres',
        database: new URL(lease.url).pathname.slice(1),
        credentialRef: 'postgres:proof',
        sourceObjects: [],
      }),
    },
    probe: new PostgresCanvasTransformDataSampleProbe({
      credentialResolver: { resolveCredential: async () => lease.url },
      now: () => new Date('2026-12-01T00:00:00Z'),
    }),
  });
  const result = await previewRows.executeSqlDraft(
    {
      ...sqlTarget,
      schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
      sql,
      contextSha256,
      draftRevision,
      limit: 3,
    },
    sqlAuth
  );
  expect(result.sample.columns.map((column) => column.name)).toEqual(['pedido', 'total']);
  expect(result.sample.rows).toEqual([{ values: ['P1', '1234567890.12'] }]);
}

describe.skipIf(adminUrl === undefined)('legacy dbt consumer on native PostgreSQL', () => {
  let lease: Lease;
  let pool: Pool;
  let store: PostgresWorkspaceGraphDraftStore;

  beforeAll(async () => {
    lease = await allocateDisposablePostgresDatabase(adminUrl!, 'retained_dbt');
    pool = new Pool({ connectionString: lease.url });
    const config = { pool, schema: 'drafts' };
    store = new PostgresWorkspaceGraphDraftStore(config);
    await store.migrate();
    await new PostgresCanvasAuthoringAuthorityStore(config).migrate();
    await pool.query('CREATE SCHEMA raw');
    await pool.query('CREATE TABLE raw.orders (order_id text, amount numeric(12,2))');
    await pool.query('INSERT INTO raw.orders VALUES ($1,$2)', ['P1', '1234567890.12']);
  });

  afterAll(async () => {
    try {
      await pool?.end();
    } finally {
      await lease?.dispose();
    }
  });

  it('reopens the previous revision, compiles and previews the decimal, then saves and reopens its identities and aliases', async () => {
    const old = retainedDbtHarness();
    const legacy = await proposeSql(old, 'SELECT p.order_id AS pedido FROM pedidos p');
    retainModel(old.target, legacy);
    const revision = await saveModelSqlDraft(store, old, WORKSPACE_GRAPH_DRAFT_INITIAL_REVISION);
    const before = await store.read(old.record.scope);
    const h = reopenFile(store, lease);
    const current = await h.query.execute(sqlTarget, sqlAuth);
    expect(current).toMatchObject({
      draftRevision: revision,
      diagnostics: [],
      sql: expect.stringContaining('pedido'),
    });
    const sql =
      'SELECT p.order_id AS pedido, p.amount AS total FROM pedidos p WHERE p.amount IS NOT NULL';
    const proposal = await proposeSql(h, sql);
    await preview(h, lease, sql);
    expect(await store.read(h.record.scope)).toEqual(before);
    expect(proposal.sidecar.relations.find((entry) => entry.producerRef)).toEqual(
      legacy.sidecar.relations.find((entry) => entry.producerRef)
    );
    retainModel(h.target, proposal);
    const saved = await saveModelSqlDraft(store, h, revision);
    const reopened = reopenFile(store, lease);
    const context = await reopened.query.execute(sqlTarget, sqlAuth);
    expect(context).toMatchObject({
      draftRevision: saved,
      semanticPlanSha256: proposal.semanticPlan.sha256,
      diagnostics: [],
    });
    expect(context.sql).toContain('total');
    await preview(reopened, lease, context.sql!);
  });

  it('renews a saved worksheet dependency and reopens both placements against the verified producer', async () => {
    const config = { pool, schema: 'worksheet_renewal' };
    const worksheetStore = new PostgresWorkspaceGraphDraftStore(config);
    await worksheetStore.migrate();
    await new PostgresCanvasAuthoringAuthorityStore(config).migrate();
    await pool.query('CREATE TABLE raw.client (client_id text, country text)');
    const { h, retained, instances, input, current, file } = await worksheetRenewalHarness();
    const database = new URL(lease.url).pathname.slice(1);
    const descriptor = new PostgresDbtModelOutputTypes({
      resolveCredential: () => Promise.resolve(lease.url),
    });
    file.describeOutput.mockImplementation((target, sql) =>
      descriptor.describe({ ...target, database }, sql)
    );
    const revision = await saveModelSqlDraft(
      worksheetStore,
      { draft: h.record.draftPayload, record: h.record },
      WORKSPACE_GRAPH_DRAFT_INITIAL_REVISION
    );
    h.read.mockImplementation(async () => {
      const record = await worksheetStore.read(h.record.scope);
      if (!record) throw new Error('Expected the saved worksheet draft.');
      return {
        ...record,
        draftPayload: WorkspaceGraphAuthoringDraftSchema.parse(record.draftPayload),
      };
    });
    const request = { ...input, expectedRevision: revision };
    const proposal = await h.query.execute(request, h.context);
    if (proposal.status !== 'valid') throw new Error('Expected the renewed worksheet proposal.');
    const confirmation = await h.query.execute(
      { ...request, verifyContextSha256: proposal.contextSha256 },
      h.context
    );
    expect(confirmation.status).toBe('current');
    const saved = await saveModelSqlDraft(
      worksheetStore,
      { draft: proposal.draft, record: h.record },
      revision
    );
    const reopened = await h.read();
    expect(reopened.revision).toBe(saved);
    const owner = reopened.draftPayload.nodes.find(({ id }) => id === retained.node.id)!;
    expect(readWorkspaceDbtModelReference(owner)).toEqual(current);
    expect(
      reopened.draftPayload.nodes.filter(({ definitionId }) => definitionId === owner.id)
    ).toEqual(instances);
    const placed = resolveWorkspaceNodeInstances(reopened.draftPayload.nodes).filter(
      ({ definitionId }) => definitionId === owner.id
    );
    const verified = await file.resolver.resolve(placed, h.context);
    for (const { id } of instances)
      expect(verified.get(id)?.observedOutput).toEqual(current.observedOutput);
  });
});
