import { readWorkspaceDbtModelReference, resolveWorkspaceNodeInstances } from '@dvt/contracts';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { getPluginPortMap } from '../../plugins/registry';
import { emptyModel } from './canvasColumnOutputAuthoring.test-support';
import { createCanvasDbtModelDefinition } from './canvasDbtModelReference';
import { dbtModelProjection, observedModelReceipt } from './canvasDbtModelReference.test-fixtures';
import { bindCanvasDbtOutput } from './canvasDbtModelOutputBinding';
import type { CanvasDraftSession } from './canvasDraftSession';
import {
  resolveCanvasEdgeCreationTransaction,
  resolveCanvasEdgeReconnectTransaction,
} from './canvasEdgeAdmissionTransaction';
import { bindCanvasInputField } from './canvasInputBindingAuthoring';
import { createCanvasNodeInstance } from './canvasNodeInstance';
import type { ObserveCanvasDbtOutput } from '../../ports/dbtSelectedModelAnalysis';
import { applyCanvasInspectorNodeDraftWithInputsToSession } from './canvasInspectorAuthoringCommand';
import { createCanvasInspectorNodeDraft } from './canvasInspectorAuthoringModel';

type LinkedModelFixture = {
  args: Parameters<typeof resolveCanvasEdgeCreationTransaction>[0];
  definition: ReturnType<typeof createCanvasDbtModelDefinition>;
  instance: ReturnType<typeof createCanvasNodeInstance>;
  consumer: ReturnType<typeof emptyModel>;
  reference: NonNullable<ReturnType<typeof readWorkspaceDbtModelReference>>;
  observeOutput: Mock<ObserveCanvasDbtOutput>;
};

function linkedModel(): LinkedModelFixture {
  const definition = createCanvasDbtModelDefinition(dbtModelProjection, 'model.demo.clientes');
  const reference = readWorkspaceDbtModelReference(definition)!;
  const instance = createCanvasNodeInstance(definition, new Set(), 'dbt-instance');
  const consumer = emptyModel();
  const nodes = resolveWorkspaceNodeInstances([definition, instance, consumer]);
  const draftSession: CanvasDraftSession = {
    syncState: 'editing',
    baseline: { record: null },
    draftRevision: 'dbt-connection-draft',
    workingSet: {
      visibleNodeIds: [instance.id, consumer.id],
      visibleEdges: [],
      pendingExplicitNodeIds: [],
    },
  };
  const observeOutput = vi.fn<ObserveCanvasDbtOutput>(async () => observedModelReceipt(reference));
  const args = {
    canonicalNodesById: new Map(nodes.map((node) => [node.id, node])),
    draftSession,
    connection: {
      source: instance.id,
      sourceHandle: null,
      target: consumer.id,
      targetHandle: null,
    },
    edges: [],
    pluginPortMap: getPluginPortMap(),
    observeOutput,
  };
  return { args, definition, instance, consumer, reference, observeOutput };
}

describe('authorized dbt output on Canvas dependencies', () => {
  it('observes and binds a genuinely new dbt field in the same model draft command', async () => {
    const { args, instance, consumer, reference, observeOutput } = linkedModel();
    const { fieldId } = reference.fields[0]!;
    const edge = {
      sourceId: instance.id,
      targetId: consumer.id,
      inputBindings: { version: 'v1' as const, fields: [] },
    };
    const { draftSession } = args;
    const result = await applyCanvasInspectorNodeDraftWithInputsToSession({
      ...args,
      draftSession: {
        ...draftSession,
        workingSet: { ...draftSession.workingSet, visibleEdges: [edge] },
      },
      node: consumer,
      draft: { ...createCanvasInspectorNodeDraft(consumer), name: 'Updated model' },
      workspaceScope: {
        tenantId: 'tenant',
        projectId: 'project',
        environmentId: 'dev',
        targetAdapter: 'temporal',
      },
      changes: { inputAdditions: [{ nodeId: instance.id, columnId: fieldId }] },
      editable: true,
    });
    expect(observeOutput).toHaveBeenCalledExactlyOnceWith(reference, undefined);
    expect(result).toMatchObject({
      outcome: 'applied',
      draftSession: {
        localNodeCatalog: { [consumer.id]: { name: 'Updated model' } },
        workingSet: {
          visibleEdges: [{ inputBindings: { fields: [{ producerFieldId: fieldId }] } }],
        },
      },
    });
  });

  it.each(['created', 'reconnected'] as const)(
    'binds one observed definition when %s',
    async (outcome) => {
      const { args, definition, consumer, reference, instance, observeOutput } = linkedModel();
      const edge = { id: 'existing', source: instance.id, target: consumer.id };
      const result = await (outcome === 'created'
        ? resolveCanvasEdgeCreationTransaction(args)
        : resolveCanvasEdgeReconnectTransaction({ ...args, edge, edges: [edge] }));
      expect(result.outcome).toBe(outcome);
      if (result.outcome === 'noop') throw new Error('Expected the authorized dependency');
      expect(observeOutput).toHaveBeenCalledExactlyOnceWith(reference, undefined);
      expect(result.draftSession.workingSet.visibleNodeIds).toEqual([instance.id, consumer.id]);
      expect(result.draftSession.workingSet.visibleEdges).toMatchObject([
        { sourceId: instance.id, targetId: consumer.id },
      ]);
      const updated = result.draftSession.localNodeCatalog?.[definition.id];
      expect(updated).toBeDefined();
      expect(readWorkspaceDbtModelReference(updated!)).toMatchObject({
        fields: reference.fields,
        relationId: reference.relationId,
        observedOutput: { fields: [{ name: 'client_id', postgresType: 'text' }] },
      });
    }
  );

  it('retains the original draft when the output query fails', async () => {
    const { args, observeOutput } = linkedModel();
    const baseline = structuredClone(args.draftSession);
    observeOutput.mockRejectedValueOnce(new Error('analysis unavailable'));
    await expect(resolveCanvasEdgeCreationTransaction(args)).resolves.toEqual({
      outcome: 'noop',
      rejection: { code: 'dbt_output_unavailable' },
    });
    expect(args.draftSession).toEqual(baseline);
  });

  it.each(['denied', 'changed'] as const)(
    'rejects a reconnection when its saved observation is now %s',
    async (resolution) => {
      const { args, definition, consumer, reference, instance, observeOutput } = linkedModel();
      const old = observedModelReceipt(reference);
      const bound = bindCanvasDbtOutput(definition, old);
      const draftSession = { ...args.draftSession, localNodeCatalog: { [definition.id]: bound } };
      const edge = { id: 'existing', source: instance.id, target: consumer.id };
      if (resolution === 'denied') observeOutput.mockResolvedValueOnce(undefined);
      else observeOutput.mockResolvedValueOnce(observedModelReceipt(reference, 'integer'));
      await expect(
        resolveCanvasEdgeReconnectTransaction({ ...args, draftSession, edge, edges: [edge] })
      ).resolves.toEqual({ outcome: 'noop', rejection: { code: 'dbt_output_unavailable' } });
      expect(observeOutput).toHaveBeenCalledWith(
        readWorkspaceDbtModelReference(bound),
        old.projectRevisionSha256
      );
      expect(draftSession.localNodeCatalog[definition.id]).toBe(bound);
    }
  );

  it('skips the output query when the connection itself is rejected', async () => {
    const { args, instance, observeOutput } = linkedModel();
    const connection = { ...args.connection, target: instance.id };
    await expect(
      resolveCanvasEdgeCreationTransaction({ ...args, connection })
    ).resolves.toMatchObject({
      outcome: 'noop',
      rejection: { code: 'plugin_rule_blocked' },
    });
    expect(observeOutput).not.toHaveBeenCalled();
  });

  it('binds a field from a linked placement using its existing identity', async () => {
    const { args, instance, consumer, reference, observeOutput } = linkedModel();
    const { fieldId } = reference.fields[0]!;
    const result = await bindCanvasInputField({
      ...args,
      source: { nodeId: instance.id, columnId: fieldId },
      target: { nodeId: consumer.id },
    });
    expect(result).toMatchObject({
      outcome: 'applied',
      draftSession: {
        workingSet: {
          visibleEdges: [
            {
              sourceId: instance.id,
              targetId: consumer.id,
              inputBindings: {
                fields: [{ producerFieldId: fieldId }],
              },
            },
          ],
        },
      },
    });
    expect(observeOutput).toHaveBeenCalledOnce();
  });
});
