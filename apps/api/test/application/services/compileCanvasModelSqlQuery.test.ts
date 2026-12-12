/** Compilation proposes semantics; it never saves or runs user SQL directly. */
import {
  decodeDvtSubstraitPlanV1,
  ModelSqlCompilationRequestSchema,
  type DvtInputBindingsV1,
  type ModelSqlCompilationRequest,
} from '@dvt/contracts';
import { projectSubstraitToPostgresSql } from '@dvt/postgres-projection';
import { describe, expect, it, vi } from 'vitest';

import { CompileCanvasModelSqlQuery } from '../../../src/application/services/compileCanvasModelSqlQuery.js';
import { PrepareCanvasSqlDraftProjection } from '../../../src/application/services/prepareCanvasSqlDraftProjection.js';
import { PreviewCanvasTransformRowsUseCase } from '../../../src/application/services/previewCanvasTransformRowsUseCase.js';

import { modelSqlHarness, sqlAuth, sqlTarget } from './canvasModelSql.fixtures.js';

async function fixture(inputBindings?: DvtInputBindingsV1): Promise<
  Omit<ReturnType<typeof modelSqlHarness>, 'query'> & {
    query: CompileCanvasModelSqlQuery;
    input: ModelSqlCompilationRequest;
  }
> {
  const h = modelSqlHarness();
  if (inputBindings != null) {
    const edge = h.draft.edges.find((candidate) => candidate.sourceId === 'source-client')!;
    edge.metadata = { inputBindings };
  }
  const context = await h.query.execute(sqlTarget, sqlAuth);
  const query = new CompileCanvasModelSqlQuery(h.query);
  const input = {
    ...sqlTarget,
    draftRevision: context.draftRevision,
    contextSha256: context.contextSha256,
    sql: 'SELECT country FROM client',
  };
  return { ...h, query, input };
}

describe('CompileCanvasModelSql', () => {
  it('returns a complete pinned canonical proposal without rebinding implicit inputs', async () => {
    const h = await fixture();
    const result = await h.query.execute(h.input, sqlAuth);
    expect(result.status).toBe('valid');
    if (result.status !== 'valid') throw new Error('Expected an admitted proposal.');
    expect(result.columns.map((column) => column.name)).toEqual(['country']);
    expect(result.inputAdditions).toEqual([]);
    expect(result.semanticDocument.semanticPlan.sha256).toHaveLength(64);
    expect(h.projection.execute).not.toHaveBeenCalled();
  });
  it.each([
    'SELECT client.client_id AS client_id, client.country AS country FROM raw.client',
    'SELECT raw.client.client_id, raw.client.country FROM "raw"."client"',
    'SELECT raw.client.* FROM raw.client',
  ])('compiles a prepared physical reference with its original provenance: %s', async (sql) => {
    const h = await fixture({
      version: 'v1',
      fields: [{ inputId: 'client-key', producerFieldId: 'client_id' }],
    });
    const result = await h.query.execute({ ...h.input, sql }, sqlAuth);
    if (result.status !== 'valid') throw new Error(JSON.stringify(result.diagnostics));
    expect(result.columns.map(({ name }) => name)).toEqual(['client_id', 'country']);
    expect(result.inputAdditions).toEqual([{ nodeId: 'source-client', columnId: 'country' }]);
    expect(result.semanticDocument.sidecar.relations).toContainEqual(
      expect.objectContaining({
        sourceRef: h.draft.nodes.find((node) => node.id === 'source-client')?.metadata
          ?.connectedSourceRef,
      })
    );
  });
  it.each([
    'SELECT FROM',
    'DELETE FROM client',
    'SELECT upper(country) FROM client',
    'SELECT country FROM public.client',
    'SELECT country FROM unrelated.raw.client',
    'SELECT raw.client.country FROM raw.client AS c',
  ])('rejects syntax or unrepresentable SQL atomically: %s', async (sql) => {
    const h = await fixture();
    const result = await h.query.execute({ ...h.input, sql }, sqlAuth);
    expect(result).toMatchObject({
      status: 'invalid',
      diagnostics: [expect.objectContaining({ message: expect.any(String) })],
    });
    expect(result).not.toHaveProperty('semanticDocument');
  });
  it.each([
    ['SELECT count(*) FROM raw.orders', 'raw.orders'],
    ['WITH client AS (SELECT * FROM raw.orders) SELECT count(*) FROM client', 'raw.orders'],
    [
      'WITH client AS (SELECT * FROM raw.orders), t AS (SELECT * FROM client) SELECT count(*) FROM t',
      'raw.orders',
    ],
    ['WITH client AS (SELECT * FROM client) SELECT count(*) FROM client', 'raw.client'],
    [
      'SELECT count(*) FROM (WITH client AS (SELECT * FROM raw.orders) SELECT * FROM client) AS t',
      'raw.orders',
    ],
    [
      'SELECT count(*) FROM raw.orders UNION ALL (WITH client AS (SELECT * FROM raw.orders) SELECT count(*) FROM client)',
      'raw.orders',
    ],
  ])('keeps the connected COUNT input in Canvas: %s', async (sql, table) => {
    const h = await fixture();
    const projection = new PrepareCanvasSqlDraftProjection(h.query);
    const result = await projection.execute(
      { ...h.input, sql, schemaVersion: 'canvas-transform-sql-draft-data-sample.v1', limit: 20 },
      sqlAuth
    );
    expect(result.response.columns).toMatchObject([{ name: 'count', dataType: 'bigint' }]);
    expect(result.connectionRef.connectionId).toBe('local-postgres-proof');
    expect(result.projection.sql).toContain('count(*)');
    expect(result.projection.sql).toContain(`FROM ${table}`);
  });
  it.each([
    ['SELECT json_agg(1) FROM raw.orders', 'workspace_sql_required'],
    ['SELECT country FROM raw.absent', 'workspace_sql_required'],
    ['SELECT upper(country) FROM client', 'invalid_model'],
    ['SELECT * FROM raw.orders CROSS JOIN client', 'invalid_model'],
    [
      'WITH client AS (SELECT * FROM raw.orders) SELECT json_agg(1) FROM client',
      'workspace_sql_required',
    ],
    [
      'WITH client AS (SELECT * FROM raw.orders), t AS (SELECT * FROM client) SELECT json_agg(1) FROM t',
      'workspace_sql_required',
    ],
    ['WITH client AS (SELECT * FROM client) SELECT json_agg(1) FROM client', 'invalid_model'],
    [
      'WITH t AS (SELECT * FROM client), client AS (SELECT * FROM raw.orders) SELECT * FROM t',
      'invalid_model',
    ],
    [
      'WITH RECURSIVE t AS (SELECT * FROM client), client AS (SELECT * FROM raw.orders) SELECT * FROM t',
      'workspace_sql_required',
    ],
    [
      'SELECT json_agg(1) FROM (WITH client AS (SELECT * FROM raw.orders) SELECT * FROM client) AS t',
      'workspace_sql_required',
    ],
    [
      'SELECT json_agg(1) FROM raw.orders UNION ALL (WITH client AS (SELECT * FROM raw.orders) SELECT json_agg(1) FROM client)',
      'workspace_sql_required',
    ],
    [
      'SELECT * FROM (WITH client AS (SELECT * FROM raw.orders) SELECT * FROM client) AS t JOIN client ON true',
      'invalid_model',
    ],
    ['WITH client AS (DELETE FROM raw.orders RETURNING *) SELECT * FROM client', 'invalid_model'],
    ['DELETE FROM raw.orders', 'invalid_model'],
  ])('routes only admissible independent SQL to workspace execution: %s', async (sql, code) => {
    const h = await fixture();
    const projection = new PrepareCanvasSqlDraftProjection(h.query);
    await expect(
      projection.execute(
        { ...h.input, sql, schemaVersion: 'canvas-transform-sql-draft-data-sample.v1', limit: 20 },
        sqlAuth
      )
    ).rejects.toMatchObject({ code });
  });
  it('rejects a stale context before parsing or proposing identities', async () => {
    const h = await fixture();
    await expect(
      h.query.execute(
        ModelSqlCompilationRequestSchema.parse({ ...h.input, contextSha256: 'a'.repeat(64) }),
        sqlAuth
      )
    ).rejects.toMatchObject({ code: 'stale_context' });
  });
  it('projects the editable seed only for the context query and keeps the compilation identity', async () => {
    const h = modelSqlHarness();
    const initial = await h.query.execute(sqlTarget, sqlAuth);
    const compiler = new CompileCanvasModelSqlQuery(h.query);
    const sql = 'SELECT country FROM raw.client';
    const input = {
      ...sqlTarget,
      draftRevision: initial.draftRevision,
      contextSha256: initial.contextSha256,
      sql,
    };
    const proposal = await compiler.execute(input, sqlAuth);
    if (proposal.status !== 'valid') throw new Error('Expected a valid Model fixture.');
    const target = h.draft.nodes.find((node) => node.id === sqlTarget.transformNodeId)!;
    target.metadata = {
      transformAuthoring: {
        version: 'v1',
        mode: 'substrait',
        semanticDocument: proposal.semanticDocument,
      },
    };

    const editor = await h.query.execute(sqlTarget, sqlAuth);
    const { prepared, response } = await compiler.prepare(
      { ...input, contextSha256: editor.contextSha256 },
      sqlAuth
    );
    expect(editor.sql).toContain('client');
    expect(prepared.response).toMatchObject({
      contextSha256: editor.contextSha256,
      draftRevision: editor.draftRevision,
      sql: null,
    });
    expect(response.status).toBe('valid');
  });
  it('does not coerce an unknown publication type into a supported one', async () => {
    const h = modelSqlHarness();
    h.draft.nodes[1]!.metadata = {
      ...h.draft.nodes[1]!.metadata,
      columns: [{ name: 'country', type: 'numeric', nullable: true }],
    };
    const context = await h.query.execute(sqlTarget, sqlAuth);
    const query = new CompileCanvasModelSqlQuery(h.query);
    expect(
      await query.execute(
        {
          ...sqlTarget,
          draftRevision: context.draftRevision,
          contextSha256: context.contextSha256,
          sql: 'SELECT country FROM client',
        },
        sqlAuth
      )
    ).toMatchObject({
      status: 'invalid',
      diagnostics: [expect.objectContaining({ code: 'unknown_type' })],
    });
  });
  it('keeps Source publication restrictions when preparing the logical namespace', async () => {
    const h = modelSqlHarness();
    const context = await h.query.execute(sqlTarget, sqlAuth);
    const query = new CompileCanvasModelSqlQuery(h.query);
    const candidate = await query.execute(
      {
        ...sqlTarget,
        draftRevision: context.draftRevision,
        contextSha256: context.contextSha256,
        sql: 'SELECT country FROM client',
      },
      sqlAuth
    );
    if (candidate.status !== 'valid')
      throw new Error('Expected a real Source publication fixture.');
    h.draft.nodes[1]!.metadata = {
      ...h.draft.nodes[1]!.metadata,
      transformAuthoring: {
        version: 'v1',
        mode: 'substrait',
        semanticDocument: candidate.semanticDocument,
      },
    };
    const limited = await h.query.execute(sqlTarget, sqlAuth);
    expect(
      limited.inputs
        .find((input) => input.sqlName === 'client')
        ?.columns.map((column) => column.name)
    ).toEqual(['country']);
    expect(
      await query.execute(
        {
          ...sqlTarget,
          draftRevision: limited.draftRevision,
          contextSha256: limited.contextSha256,
          sql: 'SELECT client_id FROM raw.client',
        },
        sqlAuth
      )
    ).toMatchObject({
      status: 'invalid',
      diagnostics: [expect.objectContaining({ code: 'unknown_column' })],
    });
  });
  it('executes canonical SQL through the existing bounded probe without graph writes', async () => {
    const h = modelSqlHarness();
    const context = await h.query.execute(sqlTarget, sqlAuth);
    const compilation = new CompileCanvasModelSqlQuery(h.query);
    const previewTransformRows = vi.fn(async () => ({
      columns: [{ name: 'country', type: 'text', nullable: true }],
      rows: [{ values: ['ES'] }],
      truncated: false,
      queriedAt: '2026-11-17T00:00:00.000Z',
      navigation: 'bounded-first-page' as const,
    }));
    const rows = new PreviewCanvasTransformRowsUseCase({
      projection: h.projection,
      sqlDraftProjection: new PrepareCanvasSqlDraftProjection(compilation),
      connectionCatalog: {
        getConnection: vi.fn(async () => ({
          id: 'test',
          name: 'test',
          type: 'postgres' as const,
          database: 'test',
          credentialRef: 'test',
          sourceObjects: [],
        })),
      },
      probe: { previewTransformRows },
    });
    const before = JSON.stringify(h.record);
    const result = await rows.executeSqlDraft(
      {
        ...sqlTarget,
        schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
        draftRevision: context.draftRevision,
        contextSha256: context.contextSha256,
        sql: 'SELECT country FROM client',
        limit: 20,
      },
      sqlAuth
    );
    expect(result.sample.rows).toEqual([{ values: ['ES'] }]);
    expect(previewTransformRows).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 20, sql: expect.stringContaining('raw.client') })
    );
    expect(JSON.stringify(h.record)).toBe(before);
    expect(h.projection.execute).not.toHaveBeenCalled();
  });
  it('does not claim provenance for an available file producer absent from the canonical query closure', async () => {
    const h = await fixture();
    const admitted = await h.query.prepare(h.input, sqlAuth);
    if (admitted.response.status !== 'valid' || admitted.prepared.response.connectionRef == null)
      throw new Error('Expected a complete compilation fixture.');
    const document = {
      plan: decodeDvtSubstraitPlanV1(admitted.response.semanticDocument),
      sidecar: admitted.response.semanticDocument.sidecar,
    };
    const provenance = {
      canvasId: sqlTarget.canvasId,
      uniqueId: 'model.fixture.unused',
      contentSetSha256: admitted.response.sqlSha256,
      analysisSha256: admitted.response.semanticDocument.semanticPlan.sha256,
    };
    const producer = {
      document,
      connection: admitted.prepared.response.connectionRef,
      projection: await projectSubstraitToPostgresSql(document),
      provenance,
    };
    const prepared = {
      ...admitted.prepared,
      graph: {
        ...admitted.prepared.graph,
        externalProducers: new Map([['unused-file', producer]]),
      },
      externalProjections: new Map([['unused-file', producer.projection]]),
      modelRefs: new Map([['unused-file', provenance]]),
    };
    const compilation = { prepare: async () => ({ ...admitted, prepared }) };
    const result = await new PrepareCanvasSqlDraftProjection(compilation).execute(
      { ...h.input, schemaVersion: 'canvas-transform-sql-draft-data-sample.v1', limit: 20 },
      sqlAuth
    );
    expect(result.modelRefs).toEqual([]);
    expect(result.projection.sql).toContain('raw.client');
  });
});
