import {
  decodeDvtSubstraitPlanV1,
  DvtTransformAuthoringAuthorityV1Schema,
  resolveWorkspaceNodeInstances,
  WorkspaceGraphAuthoringDraftSchema,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import { deriveSubstraitSchemas, type SubstraitDocument } from '@dvt/substrait-analysis';
import { describe, expect, it, vi } from 'vitest';

import { CompileCanvasModelSqlQuery } from '../../../src/application/services/compileCanvasModelSqlQuery.js';
import { classifyDvtRelationFamily } from '../../../src/application/services/dvtRelationFamily.js';
import { PrepareCanvasSqlDraftProjection } from '../../../src/application/services/prepareCanvasSqlDraftProjection.js';
import { inspectWorksheetModelSql } from '../../../src/application/services/worksheetCanvasModelSql.js';
import { worksheetSourceDiagnostic } from '../../../src/application/services/worksheetDiagnosticSource.js';
import { matchesConfirmedProposal } from '../../../src/application/services/worksheetProposalIdentity.js';
import { buildWorkspaceGraphDraftSaveRequest } from '../../fixtures/workspaceGraphDraftFixture.js';

import {
  fileWorksheetModelHarness,
  nativeWorksheetModelHarness,
  worksheetCanvasHarness,
} from './worksheetCanvasModel.fixtures.js';

function expectSharedDefinition(document: SubstraitDocument): void {
  const { index } = deriveSubstraitSchemas(document);
  const entries = [...index.relations.values()];
  expect(entries.filter((entry) => entry.relation.relType.case === 'read')).toHaveLength(1);
  const references = entries.filter((entry) => entry.relation.relType.case === 'reference');
  expect(references).toHaveLength(2);
  const variant = references[0]!.relation.relType;
  if (variant.case !== 'reference') throw new Error('Expected reference');
  variant.value.subtreeOrdinal = 99;
  expect(() => classifyDvtRelationFamily([document])).toThrow(/reference/i);
}

describe('ProposeWorksheetCanvasModel', () => {
  it.each([
    { kind: 'native', setup: nativeWorksheetModelHarness },
    { kind: 'dbt', setup: fileWorksheetModelHarness },
  ])('rebinds local $kind field IDs but rejects a changed producer field', async ({ setup }) => {
    const h = await setup();
    const confirmed = await h.query.execute(h.input, h.context);
    const fresh = await h.query.execute(h.input, h.context);
    if (confirmed.status !== 'valid' || fresh.status !== 'valid')
      throw new Error('Expected two complete proposals');
    const request = buildWorkspaceGraphDraftSaveRequest({
      scope: confirmed.scope,
      draft: confirmed.draft,
      idempotencyKey: 'worksheet-canvas-model:' + confirmed.proposalSha256,
    });
    expect(matchesConfirmedProposal(fresh, request)).toBe(true);

    const target = fresh.draft.nodes.find((node) => node.id === fresh.modelId)!;
    const authority = DvtTransformAuthoringAuthorityV1Schema.parse(
      target.metadata?.transformAuthoring
    );
    const producer = authority.semanticDocument.sidecar.relations.find(
      (r) => r.producerRef
    )?.producerRef;
    expect(producer).toBeDefined();
    producer!.fields[0]!.producerFieldId = 'changed-external';
    target.metadata!['transformAuthoring'] = authority;
    expect(matchesConfirmedProposal(fresh, request)).toBe(false);
  });

  it('only proposes one authorized source for a join with a named literal union', async () => {
    const h = worksheetCanvasHarness();
    const sql = `WITH versions(client,tag) AS (SELECT '1', 'A' UNION ALL SELECT '2','B')
    SELECT o.order_id,v.tag FROM raw.orders o JOIN versions v ON v.client=o.order_id`;
    const result = await h.query.execute({ ...h.input, sql }, h.context);
    if (result.status !== 'valid') throw new Error(JSON.stringify(result));
    const node = result.draft.nodes.find((item) => item.id === h.input.modelId)!;
    const doc = DvtTransformAuthoringAuthorityV1Schema.parse(
      node.metadata?.transformAuthoring
    ).semanticDocument;
    expect(doc.sidecar.relations.filter((r) => r.sourceRef != null)).toHaveLength(1);
    const document = { plan: decodeDvtSubstraitPlanV1(doc), sidecar: doc.sidecar };
    expect(classifyDvtRelationFamily([document])).toEqual({ hasJoin: true, hasSet: false });
    expect(result.draft.edges.filter((edge) => edge.targetId === node.id)).toHaveLength(1);
    expect(h.save).not.toHaveBeenCalled();
  });

  it('keeps a physical UNION under a JOIN subject to the mixed workload rejection', async () => {
    const h = worksheetCanvasHarness();
    const sql = `WITH combined AS (SELECT order_id FROM raw.orders UNION ALL SELECT order_id FROM raw.orders)
      SELECT o.order_id FROM raw.orders o JOIN combined v ON v.order_id=o.order_id`;
    const result = await h.query.execute({ ...h.input, sql }, h.context);
    if (result.status !== 'valid') throw new Error(JSON.stringify(result));
    const node = result.draft.nodes.find((item) => item.id === h.input.modelId)!;
    const doc = DvtTransformAuthoringAuthorityV1Schema.parse(
      node.metadata?.transformAuthoring
    ).semanticDocument;
    const document = { plan: decodeDvtSubstraitPlanV1(doc), sidecar: doc.sidecar };
    expect(classifyDvtRelationFamily([document])).toEqual({ hasJoin: true, hasSet: true });
  });

  it('resolves a shared CTE once and retains both references in the proposal', async () => {
    const h = worksheetCanvasHarness();
    const sql =
      'WITH c AS (SELECT order_id FROM raw.orders) SELECT a.order_id FROM c a CROSS JOIN c b';
    const result = await h.query.execute({ ...h.input, sql }, h.context);
    expect(result.status).toBe('valid');
    if (result.status !== 'valid') throw new Error(JSON.stringify(result));
    const node = result.draft.nodes.find((item) => item.id === h.input.modelId)!;
    const doc = DvtTransformAuthoringAuthorityV1Schema.parse(
      node.metadata?.transformAuthoring
    ).semanticDocument;
    const plan = decodeDvtSubstraitPlanV1(doc);
    expectSharedDefinition({ plan, sidecar: doc.sidecar });
    expect(h.save).not.toHaveBeenCalled();
  });

  it('refuses to capture a physical table under an identically named CTE', async () => {
    const h = worksheetCanvasHarness();
    const sql =
      'WITH orders AS (SELECT order_id FROM raw.orders) SELECT a.order_id FROM orders a CROSS JOIN raw.orders b';
    await expect(h.query.execute({ ...h.input, sql }, h.context)).rejects.toMatchObject({
      code: 'ambiguous_reference',
    });
    expect(h.save).not.toHaveBeenCalled();
  });

  it('keeps distinct aggregate aliases at the intermediate sorting input', async () => {
    const h = worksheetCanvasHarness();
    const sql =
      'SELECT count(*) AS lineas, count(order_id) AS claves FROM raw.orders ORDER BY claves';
    const result = await h.query.execute({ ...h.input, sql }, h.context);
    if (result.status !== 'valid') throw new Error('Expected typed counts');
    const node = result.draft.nodes.find((item) => item.id === h.input.modelId)!;
    const doc = DvtTransformAuthoringAuthorityV1Schema.parse(
      node.metadata?.transformAuthoring
    ).semanticDocument;
    const { index } = deriveSubstraitSchemas({
      plan: decodeDvtSubstraitPlanV1(doc),
      sidecar: doc.sidecar,
    });
    const group = [...index.relations.values()].find(
      (item) => item.relation.relType.case === 'aggregate'
    );
    expect(group?.fields.map((field) => field.displayName)).toEqual(['lineas', 'claves']);
    expect(new Set(group?.fields.map((field) => field.fieldId)).size).toBe(2);
  });

  it('proposes a complete typed target and real source relations without persisting an intermediate graph', async () => {
    const h = worksheetCanvasHarness(),
      before = globalThis.structuredClone(h.record);
    const result = await h.query.execute(h.input, h.context);
    expect(result.status).toBe('valid');
    if (result.status !== 'valid') throw new Error('Expected a complete proposal');
    expect(WorkspaceGraphAuthoringDraftSchema.safeParse(result.draft).success).toBe(true);
    const node = result.draft.nodes.find((node) => node.id === h.input.modelId)!;
    const semantic = DvtTransformAuthoringAuthorityV1Schema.parse(
      node.metadata?.transformAuthoring
    ).semanticDocument;
    const { schemas, index } = deriveSubstraitSchemas({
      plan: decodeDvtSubstraitPlanV1(semantic),
      sidecar: semantic.sidecar,
    });
    expect(schemas.get(index.rootId)).toHaveLength(1);
    expect(result.columns).toMatchObject([{ name: 'order_id', dataType: 'text', nullable: false }]);
    expect(result.draft.edges.some((edge) => edge.targetId === h.input.modelId)).toBe(true);
    const source = resolveWorkspaceNodeInstances(result.draft.nodes).find(
      (node) => node.role === 'input'
    );
    const sourcePosition =
      result.draft.nodePositions[
        result.draft.edges.find((edge) => edge.targetId === node.id)!.sourceId
      ]!;
    expect(result.draft.nodePositions[node.id]!.x - sourcePosition.x).toBeGreaterThanOrEqual(448);
    expect(source?.metadata?.columns).toEqual(
      h.physical.page.kind === 'object-page' ? h.physical.page.objects[0]!.columns : undefined
    );
    const { proposalSha256, ...body } = result;
    expect(proposalSha256).toBe(sha256HexUtf8(jcsCanonicalize(body)));
    expect(h.record).toEqual(before);
    expect(h.save).not.toHaveBeenCalled();
  });
  it('carries numeric precision, character length and temporal resolution to the confirmation', async () => {
    const h = worksheetCanvasHarness();
    const page = h.physical.page;
    if (page.kind !== 'object-page') throw new Error('Expected physical relation metadata');
    page.objects[0]!.columns = [
      { name: 'price', type: 'numeric(10,2)', nullable: false },
      { name: 'code', type: 'character(2)', nullable: true },
      { name: 'changed_at', type: 'timestamp(3) with time zone', nullable: true },
    ];
    const result = await h.query.execute(
      { ...h.input, sql: 'SELECT price, code, changed_at FROM raw.orders' },
      h.context
    );
    if (result.status !== 'valid') throw new Error('Expected a typed proposal');
    expect(result.columns.map(({ dataType }) => dataType)).toEqual([
      'numeric(10,2)',
      'character(2)',
      'timestamp(3) with time zone',
    ]);
  });
  it.each([
    ['SELECT LAG(order_id) OVER (ORDER BY order_id) AS value FROM raw.orders', 'bigint'],
    ['SELECT SUM(order_id) AS value FROM raw.orders', 'numeric(38,0)'],
  ])('proposes the typed nullable output without saving: %s', async (sql, dataType) => {
    const h = worksheetCanvasHarness();
    const page = h.physical.page;
    if (page.kind !== 'object-page') throw new Error('Expected physical relation metadata');
    page.objects[0]!.columns = [{ name: 'order_id', type: 'bigint', nullable: false }];
    const outcome = await h.query.execute({ ...h.input, sql }, h.context);
    expect(outcome).toMatchObject({
      status: 'valid',
      sqlSha256: sha256HexUtf8(sql),
      columns: [{ name: 'value', dataType, nullable: true }],
    });
    expect(h.save).not.toHaveBeenCalled();
  });
  it.each(['centimos', 'sum(order_id)', 'SUM("order_id")'])(
    'orders the projected bigint sum by %s without saving a draft',
    async (expr) => {
      const h = worksheetCanvasHarness();
      const page = h.physical.page;
      if (page.kind !== 'object-page') throw new Error('Expected physical relation metadata');
      page.objects[0]!.columns = [{ name: 'order_id', type: 'bigint', nullable: false }];
      const sql = `SELECT sum(order_id) AS centimos FROM raw.orders ORDER BY ${expr} DESC`;
      expect(await h.query.execute({ ...h.input, sql }, h.context)).toMatchObject({
        status: 'valid',
      });
      expect(h.save).not.toHaveBeenCalled();
    }
  );
  it('points to the original qualified column even when the query was rebound', async () => {
    const h = worksheetCanvasHarness();
    const sql = '/*🦅*/ SELECT\n  s.net_centss FROM raw.orders AS s';
    const outcome = await h.query.execute({ ...h.input, sql }, h.context);
    expect(outcome).toMatchObject({
      status: 'invalid',
      diagnostics: [
        {
          code: 'unknown_column',
          startOffset: sql.indexOf('s.net'),
          endOffset: sql.indexOf(' FROM'),
        },
      ],
    });
  });
  it.each(['count(order_id)', 'sum(distinct order_id)'])(
    'locates unprojected measure %s without suggesting a different alias',
    async (expr) => {
      const h = worksheetCanvasHarness();
      const page = h.physical.page;
      if (page.kind !== 'object-page') throw new Error('Expected physical relation metadata');
      page.objects[0]!.columns = [{ name: 'order_id', type: 'bigint', nullable: false }];
      const sql = `SELECT sum(order_id) AS centimos FROM raw.orders ORDER BY ${expr} DESC`;
      const outcome = await h.query.execute({ ...h.input, sql }, h.context);
      expect(outcome).toMatchObject({
        status: 'invalid',
        diagnostics: [{ startOffset: sql.lastIndexOf(expr), endOffset: sql.lastIndexOf(' DESC') }],
      });
      if (outcome.status === 'invalid')
        expect(outcome.diagnostics[0]?.orderBy?.alias).toBeUndefined();
      expect(h.save).not.toHaveBeenCalled();
    }
  );
  it('maps a binding diagnostic to the original sort expression and matching alias', async () => {
    const sql = 'SELECT sum(order_id) AS centimos FROM raw.orders ORDER BY SUM("order_id") DESC';
    const bound = sql.replace('raw.orders', 'orders');
    const original = await inspectWorksheetModelSql(sql, []);
    const rebound = await inspectWorksheetModelSql(bound, []);
    const diagnostic = worksheetSourceDiagnostic(
      {
        code: 'unsupported_sql',
        source: 'binding',
        message: 'ORDER BY',
        startOffset: bound.indexOf('SUM'),
      },
      { sql, ast: original.ast },
      { sql: bound, ast: rebound.ast }
    );
    expect(diagnostic).toMatchObject({
      startOffset: sql.indexOf('SUM'),
      endOffset: sql.indexOf(' DESC'),
      orderBy: { alias: 'centimos' },
    });
  });
  it('returns the unknown-column diagnostic without publishing a draft', async () => {
    const h = worksheetCanvasHarness();
    const sql = 'SELECT missing FROM raw.orders';
    const outcome = await h.query.execute({ ...h.input, sql }, h.context);
    expect(outcome).toMatchObject({
      status: 'invalid',
      sqlSha256: sha256HexUtf8(sql),
      diagnostics: [{ code: 'unknown_column', message: expect.any(String) }],
    });
    expect(outcome).not.toHaveProperty('draft');
    expect(h.save).not.toHaveBeenCalled();
  });
  it('rejects statements outside the read-only proposal rail', async () => {
    const h = worksheetCanvasHarness();
    await expect(
      h.query.execute({ ...h.input, sql: 'DELETE FROM raw.orders' }, h.context)
    ).rejects.toBeInstanceOf(Error);
    expect(h.draft.nodes).toEqual([]);
    expect(h.save).not.toHaveBeenCalled();
  });
  it('denies before any draft or connection/catalog read', async () => {
    const h = worksheetCanvasHarness();
    h.decide.mockResolvedValueOnce({ ok: false, reason: 'ACTION_NOT_GRANTED' });
    await expect(h.query.execute(h.input, h.context)).rejects.toMatchObject({
      name: 'CanvasModelSqlAccessDeniedError',
    });
    expect(h.read).not.toHaveBeenCalled();
    expect(h.getConnection).not.toHaveBeenCalled();
    expect(h.catalog.execute).not.toHaveBeenCalled();
  });
  it('rejects a stale expected revision before catalog IO and a revision changed during resolution', async () => {
    const h = worksheetCanvasHarness();
    await expect(
      h.query.execute({ ...h.input, expectedRevision: 'old' }, h.context)
    ).rejects.toMatchObject({ code: 'stale_context' });
    expect(h.catalog.execute).not.toHaveBeenCalled();
    h.read.mockResolvedValueOnce(h.record).mockResolvedValueOnce({ ...h.record, revision: 'r2' });
    await expect(h.query.execute(h.input, h.context)).rejects.toMatchObject({
      code: 'stale_context',
    });
  });
  it('rejects a foreign canvas or file authority without creating a candidate', async () => {
    const h = worksheetCanvasHarness();
    await expect(
      h.query.execute({ ...h.input, canvasId: 'foreign' }, h.context)
    ).rejects.toMatchObject({ code: 'model_unavailable' });
    h.authorityPolicy.resolveGraphDraftReadAuthority.mockResolvedValueOnce({
      kind: 'unresolved',
      reason: 'mixed_authority',
      canvasId: 'canvas-sql',
    });
    await expect(h.query.execute(h.input, h.context)).rejects.toMatchObject({
      code: 'model_unavailable',
    });
    expect(h.catalog.execute).not.toHaveBeenCalled();
  });
  it('retains an actual native Model producer edge and canonical producer reference', async () => {
    const h = await nativeWorksheetModelHarness();
    const result = await h.query.execute(h.input, h.context);
    if (result.status !== 'valid') throw new Error('Expected complete native producer proposal');
    const node = result.draft.nodes.find((node) => node.id === h.input.modelId)!;
    const semantic = DvtTransformAuthoringAuthorityV1Schema.parse(
      node.metadata?.['transformAuthoring']
    ).semanticDocument;
    expect(
      semantic.sidecar.relations.some((relation) => relation.producerRef?.nodeId === h.producerId)
    ).toBe(true);
    expect(
      result.draft.edges.some(
        (edge) => edge.sourceId === h.producerId && edge.targetId === h.input.modelId
      )
    ).toBe(true);
    expect(h.save).not.toHaveBeenCalled();
  });
  it('pins source context independently of freshly allocated proposal identities', async () => {
    const h = worksheetCanvasHarness();
    const first = await h.query.execute(h.input, h.context),
      second = await h.query.execute(h.input, h.context);
    expect(first.contextSha256).toBe(second.contextSha256);
    if (first.status !== 'valid' || second.status !== 'valid')
      throw new Error('Expected complete proposals');
    expect(first.proposalSha256).not.toBe(second.proposalSha256);
  });
  it('verifies current authority without another target compilation or projection', async () => {
    const h = worksheetCanvasHarness(),
      first = await h.query.execute(h.input, h.context);
    const compile = vi.spyOn(CompileCanvasModelSqlQuery.prototype, 'prepare');
    const project = vi.spyOn(PrepareCanvasSqlDraftProjection.prototype, 'execute');
    try {
      const result = await h.query.execute(
        { ...h.input, verifyContextSha256: first.contextSha256 },
        h.context
      );
      expect(result).toMatchObject({ status: 'current', contextSha256: first.contextSha256 });
      expect(result).not.toHaveProperty('draft');
      expect(compile).not.toHaveBeenCalled();
      expect(project).not.toHaveBeenCalled();
    } finally {
      compile.mockRestore();
      project.mockRestore();
    }
  });
});
