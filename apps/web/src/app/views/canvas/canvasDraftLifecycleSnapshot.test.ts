import { WorkspaceGraphAuthoringDraftSchema } from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import type { CanonicalNode } from '../../types/canonical';
import type { CanvasDraftSession } from './canvasDraftSession';
import { readNewCanvasCardPositions } from './canvasNodePlacement';
import {
  buildDraftWithCreatedProjectCanvas,
  buildDraftWithSelectedProjectCanvas,
} from './canvasProjectCanvasLifecycle';
import {
  buildCurrentDraftPayload,
  isCurrentDraftProjectable,
} from './canvasDraftLifecycleSnapshot';

function buildNode(overrides: Partial<CanonicalNode> & Pick<CanonicalNode, 'id'>): CanonicalNode {
  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    pluginId: overrides.pluginId ?? 'dbt',
    kind: overrides.kind ?? 'dvt:transform',
    role: overrides.role ?? 'transform',
    status: overrides.status ?? 'idle',
    tags: overrides.tags ?? ['authoring'],
    metadata: overrides.metadata,
  };
}

describe('canvas draft lifecycle snapshot', () => {
  it('keeps only the active publication policy when editing a saved Flow', () => {
    const nodes = ['a', 'b'].map((id) => buildNode({ id, pluginId: 'dvt' }));
    const canvas = {
      id: 'sales',
      kind: 'project',
      title: 'Sales',
      publicationRequirements: [{ publicationId: 'b', requires: ['a'] }],
      publicationStages: [['a'], ['b']],
    };
    const snapshot = (
      visibleNodeIds: string[],
      baseline: ReturnType<typeof buildCurrentDraftPayload> | null = null,
      document: Parameters<typeof buildCurrentDraftPayload>[2]['canvas'] = canvas
    ): ReturnType<typeof buildCurrentDraftPayload> =>
      buildCurrentDraftPayload(
        { a: { x: 0, y: 0 }, b: { x: 1, y: 0 } },
        {
          syncState: 'editing',
          draftRevision: 'rev-1',
          baseline: {
            record: baseline
              ? { draft: baseline, revision: 'rev-1', savedAt: '2026-12-31T00:00:00Z' }
              : null,
          },
          workingSet: { visibleNodeIds, visibleEdges: [], pendingExplicitNodeIds: [] },
          localNodeCatalog: {},
        },
        { canvas: document, baseline },
        { canonicalNodes: nodes, canonicalEdges: [] }
      );
    const payload = snapshot(['a', 'b']);
    expect(payload.canvas).toEqual(canvas);
    const project = buildDraftWithCreatedProjectCanvas({
      currentDraft: payload,
      command: { kind: 'project', title: 'Inventory' },
    });
    const baseline = WorkspaceGraphAuthoringDraftSchema.parse(
      buildDraftWithSelectedProjectCanvas({ currentDraft: project, canvasId: canvas.id })
    );
    expect(snapshot(['a', 'b'], baseline).canvas).toEqual(canvas);

    const removed = WorkspaceGraphAuthoringDraftSchema.parse(snapshot(['a'], baseline));
    expect(removed.nodeIds).toEqual(['a']);
    expect(removed.canvas.publicationStages).toEqual([['a']]);
    expect(removed.canvas).not.toHaveProperty('publicationRequirements');
    expect(removed.canvases?.[0]?.canvas).toEqual(removed.canvas);
    expect(removed.canvases?.[1]).toEqual(baseline.canvases?.[1]);

    const empty = WorkspaceGraphAuthoringDraftSchema.parse(snapshot([], baseline));
    expect(empty.canvas).not.toHaveProperty('publicationStages');
    expect(empty.canvas).not.toHaveProperty('publicationRequirements');
    const cleared = { id: 'sales', kind: 'project', title: 'Sales' };
    expect(snapshot(['a', 'b'], baseline, cleared).canvas).toEqual(cleared);
  });

  it('distinguishes hidden configuration from visible links by both endpoints', () => {
    const visible = { sourceId: 'a', targetId: 'b' };
    const hidden = { sourceId: 'a', targetId: 'c' };
    const nodes = ['a', 'b', 'c'].map((id) =>
      buildNode({ id, pluginId: 'dvt', kind: 'dvt:transform' })
    );
    const session: CanvasDraftSession = {
      syncState: 'editing',
      draftRevision: 'rev-1',
      baseline: { record: null },
      workingSet: {
        visibleNodeIds: ['a', 'b'],
        visibleEdges: [visible],
        pendingExplicitNodeIds: [],
      },
      localNodeCatalog: { c: nodes[2]! },
      localDefinitionEdges: [hidden],
    };
    const payload = buildCurrentDraftPayload(
      { a: { x: 1, y: 0 }, b: { x: 50, y: 0 } },
      session,
      { canvas: { kind: 'transformation', title: 'Flow' }, baseline: null },
      { canonicalNodes: nodes, canonicalEdges: [{ ...hidden, id: 'a-c', relation: 'lineage' }] }
    );
    expect(payload.edges).toHaveLength(2);
    expect(isCurrentDraftProjectable(payload, session)).toBe(true);
    const hiddenOnly = payload.edges.filter((edge) => edge.targetId === 'c');
    expect(isCurrentDraftProjectable({ ...payload, edges: hiddenOnly }, session)).toBe(false);
    expect(isCurrentDraftProjectable(payload, { ...session, localDefinitionEdges: [] })).toBe(
      false
    );
    const reversed = {
      ...session,
      workingSet: { ...session.workingSet, visibleEdges: [{ sourceId: 'b', targetId: 'a' }] },
    };
    expect(isCurrentDraftProjectable(payload, reversed)).toBe(false);
  });
  it('persists an unplaced model definition referenced by visible instances', () => {
    const definition = buildNode({ id: 'definition' });
    const instances = ['first', 'second'].map((id) => ({
      ...buildNode({ id }),
      definitionId: definition.id,
    }));
    const draftSession: CanvasDraftSession = {
      syncState: 'editing',
      baseline: { record: null },
      draftRevision: 'rev-1',
      workingSet: {
        visibleNodeIds: ['first', 'second'],
        visibleEdges: [],
        pendingExplicitNodeIds: [],
      },
      localNodeCatalog: Object.fromEntries(
        [definition, ...instances].map((node) => [node.id, node])
      ),
    };
    const payload = buildCurrentDraftPayload(
      { first: { x: 100, y: 100 }, second: { x: 300, y: 100 } },
      draftSession,
      { canvas: { kind: 'transformation', title: 'Canvas' }, baseline: null },
      { canonicalNodes: [], canonicalEdges: [] }
    );
    expect(payload.nodes.map((node) => node.id)).toEqual(
      expect.arrayContaining(['definition', 'first', 'second'])
    );
    expect(payload.nodeIds).toEqual(['first', 'second']);
    expect(payload.edges).toEqual([]);
    expect(isCurrentDraftProjectable(payload, draftSession)).toBe(true);
    expect(
      isCurrentDraftProjectable(
        { ...payload, nodes: [...payload.nodes, buildNode({ id: 'unrelated-hidden-model' })] },
        draftSession
      )
    ).toBe(false);
  });

  it.each([
    { kind: 'dvt:source', role: 'input' },
    { kind: 'dvt:transform', role: 'transform' },
  ] as const)('persists a registered $role without a placed card', ({ kind, role }) => {
    const definition = buildNode({ id: 'registered', pluginId: 'dvt', kind, role });
    const draftSession: CanvasDraftSession = {
      syncState: 'editing',
      baseline: { record: null },
      draftRevision: 'rev-1',
      workingSet: { visibleNodeIds: [], visibleEdges: [], pendingExplicitNodeIds: [] },
      localNodeCatalog: { [definition.id]: { ...definition, name: 'Configured definition' } },
    };
    const payload = buildCurrentDraftPayload(
      {},
      draftSession,
      { canvas: { kind: 'transformation', title: 'Canvas' }, baseline: null },
      { canonicalNodes: [definition], canonicalEdges: [] }
    );
    expect(payload.nodeIds).toEqual([]);
    expect(payload.nodePositions).toEqual({});
    expect(payload.nodes).toEqual([
      expect.objectContaining({ id: definition.id, name: 'Configured definition' }),
    ]);
    expect(isCurrentDraftProjectable(payload, draftSession)).toBe(true);
    expect(
      isCurrentDraftProjectable(payload, {
        ...draftSession,
        localNodeCatalog: undefined,
        baseline: {
          record: { draft: payload, revision: 'confirmed', savedAt: '2026-11-04T00:00:00Z' },
        },
      })
    ).toBe(true);
  });

  it.each([
    { persisted: { x: 420, y: 80 }, placed: { x: 120, y: 120 }, expected: { x: 420, y: 80 } },
    { persisted: undefined, placed: { x: 120, y: 120 }, expected: { x: 120, y: 120 } },
    { persisted: undefined, placed: undefined, expected: { x: 448, y: 0 } },
  ])(
    'projects a newly admitted local card at $expected before saving',
    ({ persisted, placed, expected }) => {
      const sourceNode = buildNode({
        id: 'warehouse-source',
        name: 'Postgres public',
        pluginId: 'dvt.warehouse-source',
        kind: 'dvt:source',
        role: 'input',
        tags: ['source', 'public'],
      });
      const localModelNode = buildNode({
        id: 'dbt-model-1',
        name: 'Model 1',
        pluginId: 'dvt',
        kind: 'dvt:transform',
        role: 'transform',
      });
      const draftSession: CanvasDraftSession = {
        syncState: 'editing',
        baseline: { record: null },
        draftRevision: 'rev-1',
        workingSet: {
          visibleNodeIds: ['warehouse-source', 'dbt-model-1'],
          visibleEdges: [{ sourceId: 'warehouse-source', targetId: 'dbt-model-1' }],
          pendingExplicitNodeIds: [],
        },
        localNodeCatalog: {
          'dbt-model-1': localModelNode,
        },
      };

      const saved = {
        'warehouse-source': { x: 120, y: 80 },
        ...(persisted ? { 'dbt-model-1': persisted } : {}),
      };
      const cards = placed ? [{ id: localModelNode.id, position: placed }] : [];
      const payload = buildCurrentDraftPayload(
        saved,
        draftSession,
        {
          canvas: { kind: 'dbt', title: 'dbt canvas' },
          baseline: null,
          newCardPositions: readNewCanvasCardPositions(cards, saved),
        },
        { canonicalNodes: [sourceNode], canonicalEdges: [] }
      );

      expect(payload.nodeIds).toEqual(['warehouse-source', 'dbt-model-1']);
      expect(payload.nodePositions).toEqual({
        'warehouse-source': { x: 120, y: 80 },
        'dbt-model-1': expected,
      });
      expect(payload.nodes.map((node) => node.id)).toEqual(['warehouse-source', 'dbt-model-1']);
      expect(payload.edges).toEqual([
        expect.objectContaining({ sourceId: 'warehouse-source', targetId: 'dbt-model-1' }),
      ]);
      expect(isCurrentDraftProjectable(payload, draftSession)).toBe(true);
    }
  );

  it('persists a local replacement instead of the stale canonical node with the same identity', () => {
    const canonical = buildNode({ id: 'transform-1', name: 'Before' });
    const replacement = buildNode({
      id: canonical.id,
      name: 'After',
      metadata: { transformAuthoring: { mode: 'substrait' } },
    });
    const draftSession: CanvasDraftSession = {
      syncState: 'editing',
      baseline: { record: null },
      draftRevision: 'rev-1',
      workingSet: {
        visibleNodeIds: [canonical.id],
        visibleEdges: [],
        pendingExplicitNodeIds: [],
      },
      localNodeCatalog: { [canonical.id]: replacement },
    };

    const payload = buildCurrentDraftPayload(
      { [canonical.id]: { x: 120, y: 80 } },
      draftSession,
      { canvas: { kind: 'transformation', title: 'Transform canvas' }, baseline: null },
      { canonicalNodes: [canonical], canonicalEdges: [] }
    );

    expect(payload.nodes).toEqual([expect.objectContaining({ name: 'After' })]);
    expect(payload.nodes[0]?.metadata).toEqual(replacement.metadata);
  });
});
