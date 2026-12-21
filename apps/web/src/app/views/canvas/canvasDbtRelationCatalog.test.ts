import { describe, expect, it } from 'vitest';

import { buildDbtPlannerGraphSource } from './canvasDbtPlannerGraphSource';
import { buildDbtWorkspaceArtifacts } from './canvasDbtWorkspaceArtifacts';
import type { CanonicalNode } from '../../types/canonical';
import { createDbtNodeAuthoringMetadata } from './canvasDbtAuthoringModel';
import {
  validateCanvasInspectorNodeDraft,
  applyCanvasInspectorNodeDraft,
  createCanvasInspectorNodeDraft,
} from './canvasInspectorAuthoringModel';
import { buildDbtAuthoringModelProjection } from './dbtAuthoringFieldsModel';
import { buildDbtModelNode, buildDbtSourceNode } from './dbtAuthoringFields.test-support';

type ModelChain = Readonly<{
  restored: CanonicalNode;
  node: CanonicalNode;
  graph: Pick<
    Parameters<typeof buildDbtAuthoringModelProjection>[0],
    'nodes' | 'edges' | 'kindLabels'
  >;
}>;

function renamedModelChain(): ModelChain {
  const producer = buildDbtModelNode('latest', 'Last Orders');
  const draft = createCanvasInspectorNodeDraft(producer);
  const edited = applyCanvasInspectorNodeDraft(producer, {
    ...draft,
    name: 'Ventas',
    dbt: { ...draft.dbt!, modelName: 'stg_orders', alias: 'raw_current' },
  });
  const restored = JSON.parse(JSON.stringify(edited)) as CanonicalNode;
  const source = buildDbtSourceNode('raw', 'Raw orders', 'raw');
  const node = buildDbtModelNode();
  const graph = {
    nodes: [source, restored, node],
    edges: [
      { id: 'one', sourceId: source.id, targetId: restored.id, relation: 'lineage' as const },
      { id: 'two', sourceId: restored.id, targetId: node.id, relation: 'lineage' as const },
    ],
    kindLabels: { 'dvt:source': 'Source', 'dvt:transform': 'Model' },
  };

  return { restored, node, graph };
}

describe('connected dbt relations', () => {
  it('distinguishes repeated resource titles, collapses duplicate edges and selects by ID', () => {
    const first = buildDbtSourceNode('source-a', 'Ventas', 'iberia');
    const second = buildDbtSourceNode('source-b', 'Ventas', 'latam');
    const node = buildDbtModelNode();
    const args = {
      node,
      nodes: [node, first, second],
      edges: [first, second, first].map((source, index) => ({
        id: String(index),
        sourceId: source.id,
        targetId: node.id,
        relation: 'lineage' as const,
      })),
      kindLabels: { 'dvt:source': 'Source', 'dvt:transform': 'Model' },
      authoringMetadata: createDbtNodeAuthoringMetadata(node),
    };
    const unselected = buildDbtAuthoringModelProjection(args);
    expect(unselected.originOptions.map((option) => option.value)).toEqual([first.id, second.id]);
    expect(unselected.originOptions.map((option) => option.label)).toEqual([
      'Ventas (Source) · #ce-a',
      'Ventas (Source) · #ce-b',
    ]);
    expect(unselected.selectedOriginId).toBe('');
    expect(unselected.modelArtifact).toBeNull();
    const selected = buildDbtAuthoringModelProjection({
      ...args,
      authoringMetadata: { ...args.authoringMetadata, selectedSourceId: second.id },
    });
    expect(selected.modelArtifact?.origin.nodeId).toBe(second.id);
    expect(selected.modelArtifact?.body).toContain("source('latam', 'orders')");
  });

  it('keeps the original dbt ref after a display rename and reload', () => {
    const upstream = buildDbtModelNode('latest', 'Last Orders');
    const draft = createCanvasInspectorNodeDraft(upstream);
    const changed = applyCanvasInspectorNodeDraft(upstream, { ...draft, name: 'Ventas' });
    const restored = JSON.parse(JSON.stringify(changed)) as CanonicalNode;
    const node = buildDbtModelNode();
    const projection = buildDbtAuthoringModelProjection({
      node,
      nodes: [restored, node],
      edges: [{ id: 'one', sourceId: restored.id, targetId: node.id, relation: 'lineage' }],
      kindLabels: { 'dvt:source': 'Source', 'dvt:transform': 'Model' },
      authoringMetadata: createDbtNodeAuthoringMetadata(node),
    });
    expect(projection.originOptions).toEqual([{ value: upstream.id, label: 'Ventas (Model)' }]);
    expect(projection.modelArtifact?.origin.nodeId).toBe(upstream.id);
    expect(projection.modelArtifact?.body).toContain("ref('last_orders')");
  });

  it('changes the logical reference only through an explicit name edit', () => {
    const { restored, node, graph } = renamedModelChain();
    expect(createDbtNodeAuthoringMetadata(restored)).toMatchObject({
      modelName: 'stg_orders',
      alias: 'raw_current',
    });
    const generated = buildDbtAuthoringModelProjection({
      ...graph,
      node: restored,
      authoringMetadata: createDbtNodeAuthoringMetadata(restored),
    });
    expect(generated.modelArtifact?.path).toBe('models/stg_orders.sql');
    expect(generated.modelArtifact?.content).toContain("alias='raw_current'");
    const dependency = buildDbtAuthoringModelProjection({
      ...graph,
      node,
      authoringMetadata: createDbtNodeAuthoringMetadata(node),
    });
    expect(dependency.modelArtifact?.body).toContain("ref('stg_orders')");
    expect(dependency.selectedOriginId).toBe('latest');
  });

  it('uses the same dbt selectors and references in the plan and the generated files', () => {
    const { restored, node, graph } = renamedModelChain();
    const candidate = {
      ...graph,
      edges: [...graph.edges, { ...graph.edges[1]!, id: 'three' }],
      scopedNodeIds: [],
    };
    const plan = buildDbtPlannerGraphSource(candidate);
    expect(plan).toMatchObject({
      ok: true,
      graphSource: {
        nodes: [
          {
            nodeId: restored.id,
            stepTypeConfig: { custom: { dbtStepSelector: { selector: 'stg_orders' } } },
          },
          { nodeId: node.id, metadata: { sourceRef: restored.id }, dependsOn: [restored.id] },
        ],
      },
    });
    expect(buildDbtWorkspaceArtifacts(candidate)).toMatchObject({
      ok: true,
      modelSelectors: ['orders_model', 'stg_orders'],
      artifacts: expect.arrayContaining([
        expect.objectContaining({
          path: 'models/stg_orders.sql',
          content: expect.stringContaining("alias='raw_current'"),
        }),
        expect.objectContaining({
          path: 'models/orders_model.sql',
          content: expect.stringContaining("ref('stg_orders')"),
        }),
      ]),
    });
  });

  it.each([
    ['orders_model', 'Duplicate logical dbt model name.'],
    ['invalid name', 'Invalid dbt model name.'],
    [null, 'Invalid dbt model name.'],
  ] as const)(
    'rejects a conflicting or malformed stored name %j in the selected scope',
    (modelName, message) => {
      const source = buildDbtSourceNode('raw', 'Raw orders', 'raw');
      const first = buildDbtModelNode();
      const other = buildDbtModelNode('other', 'Other');
      const conflicting = {
        ...other,
        metadata: {
          ...other.metadata,
          dbt: { ...createDbtNodeAuthoringMetadata(other), modelName },
        },
      };
      const graph = {
        nodes: [source, first, conflicting],
        edges: [first, other].map((model) => ({
          id: model.id,
          sourceId: source.id,
          targetId: model.id,
          relation: 'lineage' as const,
        })),
      };
      const reject = { ok: false, message };
      for (const project of [buildDbtPlannerGraphSource, buildDbtWorkspaceArtifacts]) {
        expect(project({ ...graph, scopedNodeIds: [] })).toEqual(reject);
        expect(project({ ...graph, scopedNodeIds: [first.id] }).ok).toBe(true);
      }
    }
  );

  it.each(['', 'order totals', '../orders', 'UPPER', 'a__b'])(
    'rejects a logical edit that would silently change %j',
    (modelName) => {
      const node = buildDbtModelNode();
      const draft = createCanvasInspectorNodeDraft(node);
      const edited = { ...draft, dbt: { ...draft.dbt!, modelName } };
      expect(validateCanvasInspectorNodeDraft(edited).dbt?.modelName).toBe(
        'dbt_model_name_invalid'
      );
      const source = buildDbtSourceNode('raw', 'Raw orders', 'raw');
      const projection = buildDbtAuthoringModelProjection({
        node,
        nodes: [source, node],
        edges: [{ id: 'src', sourceId: source.id, targetId: node.id, relation: 'lineage' }],
        kindLabels: { 'dvt:source': 'Source', 'dvt:transform': 'Model' },
        authoringMetadata: edited.dbt,
      });
      expect(projection.modelArtifact).toBeNull();
    }
  );
});
