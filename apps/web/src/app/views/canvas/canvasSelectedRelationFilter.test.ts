/** The command targets canonical relation identity; names and operand position are not a profile. */
import { describe, expect, it } from 'vitest';
import { indexSubstraitRelations, deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { createCustomerOrdersJoin } from './canvasJoin.test-support';
import { canvasFilterComparison } from './canvasFilterComparison';
import { applySelectedRelationFilter } from './canvasSelectedRelationFilter';
import { prepareRelationRemoval } from './canvasPrepareRelationRemoval';
import { transformNode } from './CanvasRelationalTreeWorkbench.test-support';
import { createCanvasRelationalTreeNodeDraft } from './canvasRelationalTreeAuthoringModel';
import { applyCanvasInspectorNodeDraft } from './canvasInspectorAuthoringModel';
import { resolveDvtTransformAuthoringMetadata } from './canvasDvtTransformAuthoring';
import { projectCanvasNodePresentationTruth } from './canvasNodePresentationProjection';

function scenario(): {
  document: ReturnType<typeof createCustomerOrdersJoin>;
  session: CanvasRelationAnalysisSession;
  index: import('@dvt/substrait-analysis').SubstraitRelationIndex;
} {
  const source = (table: string): Parameters<typeof createCustomerOrdersJoin>[0]['left'] => ({
    nodeId: table,
    schema: 'raw',
    table,
    sourceRef: {
      schemaVersion: 'connected-source-ref.v1' as const,
      connectionRef: {
        schemaVersion: 'connection-ref.v1' as const,
        connectionId: 'warehouse',
        provider: 'postgres' as const,
      },
      sourceObjectId: `relation/dvt/raw/${table}`,
    },
  });
  const document = createCustomerOrdersJoin({
    left: source('orders'),
    right: source('customers'),
    targetNodeId: 'model',
  });
  const session = new CanvasRelationAnalysisSession('model');
  session.receive(document);
  const index = indexSubstraitRelations(document);
  if (!index.ok) throw index.error;
  return { document, session, index: index.index };
}

async function expectReopenedCard({
  filtered,
  session,
  index,
  width,
}: Readonly<
  Pick<ReturnType<typeof scenario>, 'index' | 'session'> & {
    filtered: Awaited<ReturnType<typeof applySelectedRelationFilter>>;
    width: number;
  }
>): Promise<void> {
  const saved = applyCanvasInspectorNodeDraft(
    transformNode(),
    createCanvasRelationalTreeNodeDraft(transformNode(), 'inner_join', filtered)
  );
  const reopened = resolveDvtTransformAuthoringMetadata(saved);
  expect(reopened.outcome).toBe('resolved');
  if (reopened.outcome !== 'resolved' || reopened.metadata.mode === 'uninitialized')
    throw new Error('Canonical document did not reopen');
  expect(reopened.metadata.plan).toEqual(filtered.plan);
  expect(reopened.metadata.sidecar).toEqual(filtered.sidecar);
  const sources = [...index.relations.values()]
    .filter((entry) => entry.binding.sourceRef != null)
    .map((entry) => ({
      ...saved,
      id: entry.binding.relationId,
      name: entry.binding.displayName!,
      kind: 'dvt:source' as const,
      role: 'input' as const,
      metadata: {
        schema: 'raw',
        tableName: entry.binding.displayName!,
        connectedSourceRef: entry.binding.sourceRef,
        columns: entry.fields.map((field) => ({ name: field.displayName!, type: 'text' })),
      },
    }));
  const card = await projectCanvasNodePresentationTruth({
    node: saved,
    nodes: [...sources, saved],
    edges: sources.map((source) => ({
      id: `${source.id}-model`,
      sourceId: source.id,
      targetId: saved.id,
      relation: 'lineage' as const,
    })),
  });
  expect(card.columns.state).toBe('ready');
  expect(card.columns.declared).toHaveLength(width);
  expect(card.columns.declared.map((field) => field.reference)).toEqual(
    (await session.query(session.rootId)).bindings
      .filter((field) => field.parentFieldId == null)
      .map((field) => field.fieldId)
  );
}

describe('selected relation Filter command', () => {
  it.each([0, 1, 'result'] as const)(
    'filters %s and survives editing and removal',
    async (target) => {
      const { document, session, index } = scenario();
      const root = index.relations.get(index.rootId)!;
      const targetId = target === 'result' ? index.rootId : root.inputs[target]!;
      const fields = await session.query(targetId);
      const baseline = await session.query(index.rootId);
      const request = {
        intent: 'insert' as const,
        relationId: targetId,
        expectedRevision: session.revision,
        fieldId: fields.bindings[0]!.fieldId,
        capabilityId: canvasFilterComparison.capabilities[0]!.capabilityId,
        value: 'Selected only',
      };
      const filtered = await applySelectedRelationFilter(session, request);
      const next = indexSubstraitRelations(filtered);
      if (!next.ok) throw next.error;
      const filter = [...next.index.relations.values()].find(
        (entry) => entry.relation.relType.case === 'filter'
      )!;
      expect(filter.inputs).toEqual([targetId]);
      await expectReopenedCard({ filtered, session, index, width: baseline.fields.length });
      expect(deriveSubstraitSchemas(filtered).schemas.get(next.index.rootId)).toEqual(
        baseline.fields
      );
      expect(indexSubstraitRelations(document)).toEqual({ ok: true, index });
      const edited = await applySelectedRelationFilter(session, {
        ...request,
        intent: 'edit',
        relationId: filter.binding.relationId,
        expectedRevision: session.revision,
        value: 'Updated',
      });
      expect(edited.sidecar.relations).toEqual(filtered.sidecar.relations);
      expect(new Map(edited.sidecar.fields.map((field) => [field.fieldId, field]))).toEqual(
        new Map(filtered.sidecar.fields.map((field) => [field.fieldId, field]))
      );
      expect((await session.query(session.rootId)).fingerprint).not.toBe(baseline.fingerprint);
      const editedRelation = session.locate(filter.binding.relationId, session.revision).relation
        .relType;
      if (editedRelation.case !== 'filter') throw new Error('Expected Filter');
      expect(
        canvasFilterComparison.inspect(edited.plan, editedRelation.value.condition)
      ).toMatchObject({ sourceOrdinal: fields.bindings[0]!.outputOrdinal, value: 'Updated' });
      const removed = session.apply(
        (
          await prepareRelationRemoval(session, {
            relationId: filter.binding.relationId,
            expectedRevision: session.revision,
          })
        ).change
      );
      expect(removed.sidecar.relations).toEqual(document.sidecar.relations);
      expect(new Map(removed.sidecar.fields.map((field) => [field.fieldId, field]))).toEqual(
        new Map(document.sidecar.fields.map((field) => [field.fieldId, field]))
      );
      expect(deriveSubstraitSchemas(removed).schemas.get(index.rootId)).toEqual(baseline.fields);
    }
  );

  it('rejects stale revisions and foreign fields without altering the document', async () => {
    const { document, session, index } = scenario();
    const inputs = index.relations.get(index.rootId)!.inputs;
    const before = await session.query(index.rootId);
    const request = {
      intent: 'insert' as const,
      relationId: inputs[0]!,
      expectedRevision: 0,
      fieldId: document.sidecar.fields.find((field) => field.relationId === inputs[1])!.fieldId,
      capabilityId: canvasFilterComparison.capabilities[0]!.capabilityId,
      value: 'wrong scope',
    };
    await expect(applySelectedRelationFilter(session, request)).rejects.toThrow();
    await expect(
      applySelectedRelationFilter(session, { ...request, expectedRevision: 3 })
    ).rejects.toThrow();
    await expect(
      applySelectedRelationFilter(session, { ...request, relationId: 'missing' })
    ).rejects.toThrow();
    expect(await session.query(index.rootId)).toEqual(before);
    expect(session.revision).toBe(0);
  });

  it('removes a filter without dangling identities in downstream filter results', async () => {
    const { session, index } = scenario();
    const request = {
      intent: 'insert' as const,
      relationId: index.rootId,
      expectedRevision: 0,
      fieldId: (await session.query(index.rootId)).bindings[0]!.fieldId,
      capabilityId: canvasFilterComparison.capabilities[0]!.capabilityId,
      value: 'one',
    };
    await applySelectedRelationFilter(session, request);
    const firstId = session.rootId;
    const firstSchema = await session.query(firstId);
    await applySelectedRelationFilter(session, {
      ...request,
      relationId: firstId,
      expectedRevision: session.revision,
      fieldId: firstSchema.bindings[0]!.fieldId,
      value: 'two',
    });
    const secondId = session.rootId;
    expect(secondId).not.toBe(firstId);
    const before = await session.query(secondId);
    const document = session.apply(
      (
        await prepareRelationRemoval(session, {
          relationId: firstId,
          expectedRevision: session.revision,
        })
      ).change
    );
    expect(document.sidecar.relations.some((entry) => entry.relationId === firstId)).toBe(false);
    const removedIds = new Set(firstSchema.bindings.map((field) => field.fieldId));
    expect(document.sidecar.fields.some((field) => removedIds.has(field.sourceFieldId ?? ''))).toBe(
      false
    );
    expect((await session.query(secondId)).fields).toEqual(before.fields);
  });
});
