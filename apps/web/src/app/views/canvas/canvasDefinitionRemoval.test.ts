import { describe, expect, it } from 'vitest';
import type { WorkspaceGraphAuthoringCanvasWorkspace } from '@dvt/contracts';
import type { CanvasAuthoringDraftRecord } from './canvasDraftReadModel';
import type { CanvasDraftSession } from './canvasDraftSession.types';
import type { DefinitionRemovalDetails } from './canvasDefinitionRemoval';
import { createProducerInput } from '@dvt/substrait-analysis';
import type { CanonicalNode } from '../../types/canonical';
import { canvasDraftSession } from './canvasDraftSession';
import { buildCanvasAuthoringDraft } from './canvasDraftAuthoring';
import { createCanvasRelationalAuthoringDraft } from './canvasRelationalAuthoringDraft';
import { createSourceDocument } from './canvasSourceDocument';
import { projectionScenario } from './canvasProjectionScenario.test-support';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { describeDefinitions, removeConfirmedDefinition } from './canvasDefinitionRemoval';

function model(id: string): CanonicalNode {
  return {
    id,
    name: id,
    pluginId: 'dvt',
    kind: 'dvt:transform',
    role: 'transform',
    status: 'idle',
    tags: [],
    metadata: { config: { materialized: 'table' } },
  };
}

function source(): CanonicalNode {
  return {
    ...model('source'),
    kind: 'dvt:source',
    pluginId: 'dvt.warehouse-source',
    role: 'input',
  };
}

function workspace(
  id: string,
  nodes: CanonicalNode[],
  connected = false
): WorkspaceGraphAuthoringCanvasWorkspace {
  const nodeIds = nodes.map((node) => node.id);
  const links = connected ? [{ sourceId: 'source', targetId: 'sales' }] : [];
  const graph = buildCanvasAuthoringDraft({
    canvas: { id, kind: 'transformation', title: 'Flow ' + id },
    nodeIds,
    nodePositions: Object.fromEntries(
      nodeIds.map((name, index) => [name, { x: 10 * index, y: 12 }])
    ),
    visibleEdges: links,
    canonicalEdges: [],
    canonicalNodes: nodes,
  });
  return { ...graph, canvas: { ...graph.canvas, id } };
}

function fixture(
  extra: CanonicalNode[] = [],
  other: CanonicalNode[] = []
): Readonly<{
  record: CanvasAuthoringDraftRecord;
  session: CanvasDraftSession;
  targets: ReadonlyMap<string, DefinitionRemovalDetails>;
  sales: DefinitionRemovalDetails;
}> {
  const active = workspace('A', [source(), model('sales'), ...extra], true);
  const sibling = workspace('B', other);
  const draft = { ...active, activeCanvasId: 'A', canvases: [active, sibling] };
  const record = { revision: 'rev-1', savedAt: '2026-12-22T00:00:00Z', draft };
  const session = canvasDraftSession.machine.bootstrap({
    remoteDraft: record,
    canonicalNodeIds: draft.nodeIds,
    canonicalEdges: draft.edges,
  });
  const targets = describeDefinitions(record);
  return { record, session, targets, sales: targets.get('sales')! };
}

function consumer(): CanonicalNode {
  const definition = projectionScenario({ sourceNodeId: 'source', targetNodeId: 'sales' });
  const read = createProducerInput({ nodeId: 'sales', name: 'Sales', document: definition }, 1);
  return applyDvtSubstraitSemanticDocument(
    model('ranking'),
    encodeDvtSubstraitSemanticDocument(createSourceDocument([read], read))
  );
}

describe('confirmed project definition removal', () => {
  it('protects the prerequisite of an independent publication in the saved catalog', () => {
    const { record, session, sales } = fixture([model('orders')]);
    record.draft.canvas.publicationRequirements = [
      { publicationId: 'orders', requires: ['sales'] },
    ];
    expect(describeDefinitions(record).get('sales')).toMatchObject({
      blocked: 'dependency',
      consumer: 'orders',
    });
    expect(removeConfirmedDefinition(session, sales)).toBeNull();
  });
  it('detaches incoming links but keeps producers, sibling documents and the original session', () => {
    const { record, session, sales } = fixture([model('orders')]);
    const original = structuredClone(session);
    expect(sales).toMatchObject({
      kind: 'model',
      flowId: 'A',
      flowTitle: 'Flow A',
      title: 'sales',
      incoming: 1,
      blocked: null,
      revision: record.revision,
    });
    const proposed = removeConfirmedDefinition(session, sales)!;
    expect(proposed.removedDefinitionIds).toEqual(['sales']);
    expect(proposed.workingSet.visibleNodeIds).toEqual(['source', 'orders']);
    expect(proposed.workingSet.visibleEdges).toEqual([]);
    expect(proposed.localDefinitionEdges ?? []).toEqual([]);
    expect(proposed.baseline.record).toBe(record);
    expect(session).toEqual(original);
  });

  it('names the consumer of a warehouse source and never proposes a cascading deletion', () => {
    const { targets, session } = fixture();
    const dependency = targets.get('source')!;
    expect(dependency).toMatchObject({
      kind: 'source',
      warehouseSources: true,
      blocked: 'dependency',
      consumer: 'sales',
    });
    expect(removeConfirmedDefinition(session, dependency)).toBeNull();
  });

  it('protects another instance even when the explorer does not show it', () => {
    const { sales, targets, session } = fixture([{ ...model('copy'), definitionId: 'sales' }]);
    expect(targets.has('copy')).toBe(false);
    expect(sales.consumer).toBe('copy');
    expect(removeConfirmedDefinition(session, sales)).toBeNull();
  });

  it.each([
    { local: [consumer()], other: [], name: 'ranking' },
    { local: [], other: [consumer()], name: 'Flow B' },
    { local: [], other: [model('sales')], name: 'Flow B' },
    { local: [], other: [{ ...model('copy'), definitionId: 'sales' }], name: 'Flow B' },
  ])(
    'finds shared producers in $name independently of a visible connection',
    ({ local, other, name }) => {
      const { session, sales } = fixture(local, other);
      expect(sales.consumer).toBe(name);
      expect(removeConfirmedDefinition(session, sales)).toBeNull();
    }
  );

  it('respects a source override on a model instance independently of its input edge', () => {
    const alternate = { ...source(), id: 'override', name: 'Override' };
    const instance = {
      ...model('monthly'),
      definitionId: 'sales',
      instanceSource: { nodeId: alternate.id },
    };
    const { targets } = fixture([alternate, instance]);
    expect(targets.get(alternate.id)?.consumer).toBe('monthly');
  });

  it('matches a saved connected input even when its placement no longer has a line', () => {
    const document = projectionScenario({ sourceNodeId: 'extra', targetNodeId: 'count' });
    const sourceRef = document.sidecar.relations.find((relation) => relation.sourceRef)?.sourceRef;
    const extra = {
      ...source(),
      id: 'extra',
      name: 'Extra',
      metadata: { connectedSourceRef: sourceRef },
    };
    const other = applyDvtSubstraitSemanticDocument(
      model('count'),
      encodeDvtSubstraitSemanticDocument(document)
    );
    const { targets } = fixture([extra, other]);
    expect(targets.get('extra')?.consumer).toBe('count');
  });

  it('keeps an input already staged inside an incomplete graph', () => {
    const document = projectionScenario({ sourceNodeId: 'source', targetNodeId: 'sales' });
    const read = createProducerInput({ nodeId: 'sales', name: 'Sales', document }, 1);
    const relationalAuthoringDraft = createCanvasRelationalAuthoringDraft({
      sources: [
        {
          sourceNodeId: 'sales',
          read: { ...read, binding: { ...read.binding, displayName: 'Sales' } },
        },
      ],
      operations: [],
      outputRelationId: null,
      positions: new Map(),
    });
    const { sales } = fixture([{ ...model('draft'), metadata: { relationalAuthoringDraft } }]);
    expect(sales.consumer).toBe('draft');
  });

  it('excludes file authority and unreadable consumers', () => {
    const { targets } = fixture([
      { ...model('dbt'), path: 'models/dbt.sql' },
      { ...model('external'), metadata: { authority: 'dbt-project-files' } },
    ]);
    expect([...targets.keys()]).toEqual(['source', 'sales']);
    const { session, sales } = fixture([
      { ...model('bad'), metadata: { transformAuthoring: { mode: 'opaque' } } },
    ]);
    expect(sales.blocked).toBe('unreadable');
    expect(removeConfirmedDefinition(session, sales)).toBeNull();
  });

  it('fails closed on a duplicate identifier or mismatched active document', () => {
    const { record } = fixture();
    const { draft } = record;
    const duplicate = { ...draft, nodes: [...draft.nodes, draft.nodes[0]!] };
    expect(describeDefinitions({ ...record, draft: duplicate }).size).toBe(0);
    expect(describeDefinitions({ ...record, draft: { ...draft, activeCanvasId: 'B' } }).size).toBe(
      0
    );
  });

  it.each([
    'id',
    'title',
    'kind',
    'revision',
    'flowId',
    'flowTitle',
    'incoming',
    'warehouseSources',
  ] as const)('rejects altered %s at submit', (key) => {
    const { session, sales } = fixture();
    expect(removeConfirmedDefinition(session, { ...sales, [key]: 'changed' })).toBeNull();
  });

  it('requires an editing session at the confirmed revision', () => {
    const { session, sales } = fixture();
    expect(removeConfirmedDefinition({ ...session, draftRevision: 'rev-2' }, sales)).toBeNull();
    expect(
      removeConfirmedDefinition(canvasDraftSession.machine.markSaving(session), sales)
    ).toBeNull();
  });
});
