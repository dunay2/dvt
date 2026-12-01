import {
  DvtTransformAuthoringAuthorityV1Schema,
  TransformSqlProjectionRequestSchema,
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { PlannerFacade } from '@dvt/planner';
import { renderPostgresAst } from '@dvt/postgres-projection';
import { describe, expect, it, vi } from 'vitest';

import { DbtModelProducerAccessDeniedError } from '../../../src/application/ports/dbtModelProducer.js';
import { ProjectCanvasTransformSqlQuery } from '../../../src/application/services/projectCanvasTransformSqlQuery.js';
import { ResolveAuthorizedExecutableSubgraphService } from '../../../src/application/services/resolveAuthorizedExecutableSubgraph.js';
import { ResolveCanvasTransformProjection } from '../../../src/application/services/resolveCanvasTransformProjection.js';
import { buildDvtTerminalTransformPreviewDraft } from '../../fixtures/workspaceGraphDraftFixture.js';

import {
  binding,
  connectionRef,
  context,
  fixture,
  node,
  reference,
  scope,
} from './dbtModelProducer.fixtures.js';

describe('scoped dbt model producer binding', () => {
  it('does not authorize or compile an unused file predecessor during protected SQL inspection', async () => {
    const f = fixture();
    f.authorize.mockResolvedValue({ ok: false, reason: 'missing_scope' });
    const base = buildDvtTerminalTransformPreviewDraft();
    const draft: WorkspaceGraphAuthoringDraft = {
      ...base,
      nodes: [...base.nodes, node],
      nodeIds: [...base.nodeIds, node.id],
      nodePositions: { ...base.nodePositions, [node.id]: { x: 0, y: 200 } },
      edges: [
        ...base.edges,
        { id: 'unused-file', sourceId: node.id, targetId: 'transform-orders', relation: 'lineage' },
      ],
    };
    const graphDraftResolver = new ResolveAuthorizedExecutableSubgraphService({
      planner: new PlannerFacade(),
      workspaceGraphDraftStore: {
        read: async () => ({
          schemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
          revision: 'saved',
          draftPayload: draft,
        }),
      } as never,
    });
    const query = new ProjectCanvasTransformSqlQuery({
      presentation: { execute: vi.fn() },
      projection: new ResolveCanvasTransformProjection({
        graphDraftResolver,
        modelProducers: f.resolver,
      }),
    });
    const target = draft.nodes.find((candidate) => candidate.id === 'transform-orders')!;
    const result = await query.execute(
      TransformSqlProjectionRequestSchema.parse({
        canvasId: draft.canvas.id,
        transformNodeId: target.id,
        semanticPlanSha256: DvtTransformAuthoringAuthorityV1Schema.parse(
          target.metadata?.transformAuthoring
        ).semanticDocument.semanticPlan.sha256,
      }),
      context
    );
    expect(result.sql).toContain('raw.orders');
    expect(result.provenance.modelRefs).toBeUndefined();
    expect(f.authorize).not.toHaveBeenCalled();
    expect(f.resolve).not.toHaveBeenCalled();
    expect(f.analyze).not.toHaveBeenCalled();
  });

  it('compiles a repeated model once and keeps instance and assigned field identities', async () => {
    const f = fixture();
    const result = await f.resolver.resolve([node, { ...node, id: 'second-instance' }], context);
    expect([...result.keys()]).toEqual(['instance', 'second-instance']);
    expect(f.analyze).toHaveBeenCalledOnce();
    expect(f.analyze).toHaveBeenCalledWith({
      scope,
      projectRoot: '.',
      operation: { kind: 'compile', selectors: ['demo.clientes'] },
    });
    expect(result.get(node.id)?.document.sidecar.fields[0]?.fieldId).toBe('assigned-client');
    expect(await renderPostgresAst(result.get(node.id)!.projection.ast)).toContain(
      'FROM raw.client'
    );
    expect(result.get(node.id)?.projection.projection.inputs).toEqual([]);
    // Provenance belongs to the compiled native analysis, not the earlier parse-only publication.
    expect(f.projectValidatedAnalysis).toHaveBeenCalledWith(
      { scope, canvasId: binding.canvasId, onVerifiedTarget: expect.any(Function) },
      { scope, analysis: await f.analyze.mock.results[0]!.value }
    );
    expect(result.get(node.id)?.provenance).toEqual({
      canvasId: binding.canvasId,
      uniqueId: reference.uniqueId,
      contentSetSha256: 'a'.repeat(64),
      analysisSha256: 'b'.repeat(64),
    });
  });
  it('does no analyzer work for native-only selections', async () => {
    const f = fixture();
    expect((await f.resolver.resolve([], context)).size).toBe(0);
    expect(f.analyze).not.toHaveBeenCalled();
  });
  it.each([
    'select 1; select 2',
    'delete from raw.client',
    'with changed as (delete from raw.client returning *) select * from changed',
    'select * into raw.copied from raw.client',
    'select * from raw.client for update',
  ])('rejects compilation outside the read-only SELECT policy: %s', async (sql) => {
    await expect(fixture(sql).resolver.resolve([node], context)).rejects.toThrow();
  });
  it('rejects an unbound dbt parameter before describing or publishing the model', async () => {
    const model = {
      ...reference,
      fields: [{ ...reference.fields[0], dataType: 'numeric' }],
    };
    const f = fixture('SELECT (SELECT $1::numeric) AS client_id', model);
    await expect(
      f.resolver.resolve([{ ...node, metadata: { dbtModelReference: model } }], context)
    ).rejects.toThrow('unbound SQL parameters');
    expect(f.describeOutput).not.toHaveBeenCalled();
  });
  it.each([
    "SELECT '$1' AS client_id",
    'SELECT $tag$literal $1$tag$ AS client_id',
    'SELECT "$1" AS client_id FROM raw.client',
    'SELECT client_id FROM raw.client /* $1 */',
  ])('publishes ordinary SQL containing dollar-number text: %s', async (sql) => {
    const published = await fixture(sql).resolver.resolve([node], context);
    expect(published.has(node.id)).toBe(true);
  });
  it.each([
    { fields: [{ ...reference.fields[0], name: 'removed' }] },
    { fields: [{ ...reference.fields[0], dataType: 'bigint' }] },
    { connectionRef: { ...connectionRef, connectionId: 'other' } },
    { uniqueId: 'model.demo.missing' },
  ])('rejects a changed output or connection: %j', async (patch) => {
    await expect(
      fixture().resolver.resolve(
        [{ ...node, metadata: { dbtModelReference: { ...reference, ...patch } } }],
        context
      )
    ).rejects.toThrow();
  });
  it('fails before compilation for missing or foreign file authority', async () => {
    const f = fixture();
    f.resolve.mockRejectedValue(new Error('Scope denied.'));
    await expect(f.resolver.resolve([node], context)).rejects.toThrow('Scope denied.');
    expect(f.analyze).not.toHaveBeenCalled();
  });
  it('rejects a file revision change observed by the authoritative projection query', async () => {
    const f = fixture();
    f.projectValidatedAnalysis.mockRejectedValue(new Error('Project revision changed.'));
    await expect(f.resolver.resolve([node], context)).rejects.toThrow('Project revision changed.');
  });
  it('does not gain file access from permission to view the native graph', async () => {
    const f = fixture();
    f.authorize.mockResolvedValue({ ok: false, reason: 'missing_scope' });
    await expect(f.resolver.resolve([node], context)).rejects.toBeInstanceOf(
      DbtModelProducerAccessDeniedError
    );
    expect(f.resolve).not.toHaveBeenCalled();
    expect(f.analyze).not.toHaveBeenCalled();
  });
});
