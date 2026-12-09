import { prepareCanvasDbtModelCompositionReference } from './canvasDbtModelCompositionDiscovery';
import { describe, expect, it } from 'vitest';
import {
  dbtModelProjection as projection,
  observedModelReceipt,
} from './canvasDbtModelReference.test-fixtures';
import { WorkspaceGraphAuthoringDraftSchema, readWorkspaceDbtModelReference } from '@dvt/contracts';
import {
  createCanvasDbtModelDefinition,
  resolveCanvasDbtModelSignature,
} from './canvasDbtModelReference';
import { bindCanvasDbtOutput } from './canvasDbtModelOutputBinding';
import {
  prepareCanvasModelCompositionCandidate,
  admitCanvasModelCopiesToSession,
} from './canvasModelCompositionCandidate';
import { createModelOutputDependencyFixture } from './canvasModelOutputDependency.test-support';
import { getPluginPortMap } from '../../plugins/registry';
import { createCanvasNodeInstance } from './canvasNodeInstance';
import { buildCanvasAuthoringDraft } from './canvasDraftAuthoring';
import { projectWorkspaceGraphAuthoringDraftSemanticGraph } from '../../services/workspace/workspaceGraphDraftProjection';
import { resolveCanvasDvtCompositionInputs } from './canvasDvtCompositionInputCatalog';
import { createCanvasRelationalTreeProjectionDraft } from './canvasRelationalTreeProjectionAuthoring';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { resolveCanvasSubstraitGraphBindings } from './canvasSubstraitGraphBindings';
import { buildProtectedDvtPreviewProjection } from './canvasDvtPreviewProjection';
import { TRANSFORM } from './canvasOutputProjection.test-support';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

function receiptFor(
  definition: ReturnType<typeof createCanvasDbtModelDefinition>
): ReturnType<typeof observedModelReceipt> {
  return observedModelReceipt(readWorkspaceDbtModelReference(definition)!);
}

describe('native file-model definitions and instances', () => {
  it('uses the observed type modifiers and retains the Canvas identities', () => {
    const model = projection.nodes[0]!;
    const definition = createCanvasDbtModelDefinition(
      {
        ...projection,
        nodes: [{ ...model, columns: [{ name: 'client_id', dataType: 'varchar' }] }],
      },
      model.uniqueId
    );
    const declaration = readWorkspaceDbtModelReference(definition)!;
    const receipt = observedModelReceipt(declaration, 'character varying(80)');
    const observed = bindCanvasDbtOutput(definition, receipt);
    const signature = resolveCanvasDbtModelSignature(observed)!;
    const firstType = (node: typeof definition): Type['kind'] | undefined => {
      const current = resolveCanvasDbtModelSignature(node)!;
      return deriveSubstraitSchemas(current.document).schemas.get(current.index.rootId)?.[0]?.type
        .kind;
    };
    expect(firstType(definition)?.case).not.toBe('varchar');
    expect(firstType(observed)).toMatchObject({ case: 'varchar', value: { length: 80 } });
    expect(signature.reference.relationId).toBe(declaration.relationId);
    expect(signature.reference.fields).toEqual(declaration.fields);
  });
  it('registers a discovered definition only inside the complete private Apply candidate', async () => {
    const graph = await createModelOutputDependencyFixture();
    const definition = createCanvasDbtModelDefinition(projection, 'model.demo.clientes');
    const discovery = {
      definition,
      projectRevisionSha256: projection.projectRevision.contentSetSha256,
      analysisSha256: projection.analysisSha256,
      projectRoot: '.',
    };
    const copy = prepareCanvasDbtModelCompositionReference({
      nodes: [definition],
      sourceId: definition.id,
      discovery,
      receipt: receiptFor(definition),
    });
    const candidate = prepareCanvasModelCompositionCandidate({
      copy,
      nodes: [definition, graph.consumer],
      edges: [],
      targetId: graph.consumer.id,
      pluginPorts: getPluginPortMap(),
    });
    const session = {
      ...graph.draftSession,
      workingSet: { ...graph.draftSession.workingSet, visibleEdges: [] },
    };
    const before = structuredClone(session);
    const applied = admitCanvasModelCopiesToSession({
      draftSession: session,
      canonicalNodesById: graph.canonicalNodesById,
      copies: [candidate.addition],
      targetId: graph.consumer.id,
      pluginPorts: getPluginPortMap(),
    });
    expect(applied.localNodeCatalog?.[definition.id]).toEqual(copy.definition);
    expect(applied.localNodeCatalog?.[copy.node.id]?.definitionId).toBe(definition.id);
    expect(applied.workingSet.visibleNodeIds).not.toContain(definition.id);
    expect(session).toEqual(before);
  });
  it('retains one file reference across independent persisted placements without edges or copied SQL', () => {
    const definition = createCanvasDbtModelDefinition(projection, 'model.demo.clientes');
    const first = createCanvasNodeInstance(definition, new Set(), 'first');
    const second = createCanvasNodeInstance(definition, new Set([first.name]), 'second');
    const draft = buildCanvasAuthoringDraft({
      canvas: { kind: 'dvt', title: 'Canvas' },
      nodeIds: [first.id, second.id],
      nodePositions: { first: { x: 0, y: 0 }, second: { x: 250, y: 0 } },
      visibleEdges: [],
      canonicalNodes: [definition, first, second],
      canonicalEdges: [],
    });
    const saved = WorkspaceGraphAuthoringDraftSchema.parse(JSON.parse(JSON.stringify(draft)));
    expect(saved.edges).toEqual([]);
    expect(
      saved.nodes.filter((node) => node.definitionId != null).every((node) => node.metadata == null)
    ).toBe(true);
    expect(JSON.stringify(saved)).not.toContain('compiledSql');
    expect(
      saved.nodes.find((node) => node.id === definition.id)?.metadata?.transformAuthoring
    ).toBeUndefined();
    const graph = projectWorkspaceGraphAuthoringDraftSemanticGraph(saved);
    expect(
      resolveCanvasDbtModelSignature(graph.canonicalNodes.find((node) => node.id === first.id)!)
        ?.reference.fields
    ).toEqual(resolveCanvasDbtModelSignature(definition)?.reference.fields);
  });
  it('consumes the reference through existing producer Reads and protected Preview admission', () => {
    const declared = createCanvasDbtModelDefinition(projection, 'model.demo.clientes');
    const definition = bindCanvasDbtOutput(declared, receiptFor(declared));
    const instance = createCanvasNodeInstance(definition, new Set(), 'instance');
    const consumer = { ...TRANSFORM, id: 'consumer' };
    const edge = {
      id: 'manual-dependency',
      sourceId: instance.id,
      targetId: consumer.id,
      relation: 'lineage' as const,
    };
    const input = resolveCanvasDvtCompositionInputs({
      targetNodeId: consumer.id,
      nodes: [definition, instance, consumer],
      edges: [edge],
    })[0]!;
    expect(input.fields.map((field) => field.name)).toEqual(['client_id']);
    const document = createCanvasRelationalTreeProjectionDraft({
      input,
      targetNodeId: consumer.id,
    });
    const configured = applyDvtSubstraitSemanticDocument(
      consumer,
      encodeDvtSubstraitSemanticDocument(document)
    );
    const nodes = [definition, instance, configured];
    expect(
      buildProtectedDvtPreviewProjection({
        canvasId: 'native',
        canonicalNodes: [definition, instance],
        canonicalEdges: [],
        workspaceNodeIds: [instance.id],
        selectionIntent: { mode: 'explicit', nodeIds: [instance.id] },
      }).ok
    ).toBe(false);
    expect(
      resolveCanvasSubstraitGraphBindings({ node: configured, nodes, edges: [edge] }).connection
        .connectionId
    ).toBe('warehouse');
    expect(
      buildProtectedDvtPreviewProjection({
        canvasId: 'native',
        canonicalNodes: nodes,
        canonicalEdges: [edge],
        workspaceNodeIds: [instance.id, configured.id],
        selectionIntent: { mode: 'explicit', nodeIds: [configured.id] },
      }).ok
    ).toBe(true);
    expect(() =>
      applyDvtSubstraitSemanticDocument(instance, encodeDvtSubstraitSemanticDocument(document))
    ).toThrow('dbt files');
  });
  it('does not turn stale analysis into an admitted definition', () => {
    expect(() =>
      createCanvasDbtModelDefinition(
        { ...projection, freshness: 'stale-last-valid' },
        'model.demo.clientes'
      )
    ).toThrow();
    expect(() => createCanvasDbtModelDefinition(projection, 'model.demo.missing')).toThrow();
  });

  it('stages an unplaced dbt definition as a linked input and preserves file authority on Apply', async () => {
    const graph = await createModelOutputDependencyFixture();
    const definition = createCanvasDbtModelDefinition(projection, 'model.demo.clientes');
    const nodes = [definition, graph.consumer];
    const copy = prepareCanvasDbtModelCompositionReference({
      sourceId: definition.id,
      nodes,
      receipt: receiptFor(definition),
    });
    const candidate = prepareCanvasModelCompositionCandidate({
      copy,
      nodes,
      edges: [],
      targetId: graph.consumer.id,
      pluginPorts: getPluginPortMap(),
    });
    expect(copy.node.id).not.toBe(definition.id);
    expect(copy.node.definitionId).toBe(definition.id);
    expect(readWorkspaceDbtModelReference(copy.definition)?.fields).toEqual(
      readWorkspaceDbtModelReference(definition)?.fields
    );
    expect(copy.node.metadata?.transformAuthoring).toBeUndefined();
    expect(candidate.input.producer?.nodeId).toBe(copy.node.id);
    expect(candidate.input.fields.map((field) => field.name)).toEqual(['client_id']);
    const session = {
      ...graph.draftSession,
      workingSet: { ...graph.draftSession.workingSet, visibleEdges: [] },
    };
    const before = structuredClone(session);
    const applied = admitCanvasModelCopiesToSession({
      draftSession: session,
      canonicalNodesById: new Map([...graph.canonicalNodesById, [definition.id, definition]]),
      copies: [candidate.addition],
      targetId: graph.consumer.id,
      pluginPorts: getPluginPortMap(),
    });
    expect(applied.localNodeCatalog?.[copy.node.id]?.definitionId).toBe(definition.id);
    expect(applied.workingSet.visibleEdges).toContainEqual(
      expect.objectContaining({ sourceId: copy.node.id, targetId: graph.consumer.id })
    );
    expect(session).toEqual(before);
    expect(applied.localNodeCatalog?.[definition.id]).toEqual(copy.definition);
  });

  it('rejects a changed linked publication before any dependency is committed', async () => {
    const graph = await createModelOutputDependencyFixture();
    const definition = createCanvasDbtModelDefinition(projection, 'model.demo.clientes');
    const copy = prepareCanvasDbtModelCompositionReference({
      sourceId: definition.id,
      nodes: [definition],
      receipt: receiptFor(definition),
    });
    const changed = createCanvasDbtModelDefinition(projection, 'model.demo.clientes');
    expect(() =>
      prepareCanvasModelCompositionCandidate({
        copy,
        nodes: [changed, graph.consumer],
        edges: [],
        targetId: graph.consumer.id,
        pluginPorts: getPluginPortMap(),
      })
    ).toThrow();
    expect(() =>
      prepareCanvasDbtModelCompositionReference({
        sourceId: graph.consumer.id,
        nodes: graph.nodes,
        receipt: receiptFor(definition),
      })
    ).toThrow();
    expect(graph.draftSession.localNodeCatalog).toBeUndefined();
  });
});
