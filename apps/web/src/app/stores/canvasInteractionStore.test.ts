// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useCanvasInteractionStore } from './canvasInteractionStore';
import type { CanvasInspectorTarget } from './canvasInspectorTarget';
import type { SourceCardAppearance } from '../types/sourceCardAppearance';

const CANVAS_INTERACTION_STORAGE_KEY = 'dvt-web-canvas-interaction';
const WORKSPACE_KEY = 'tenant-a::project-a::dev';
const workspaceScope = { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'dev' };
const canonicalTarget = (nodeId: string): CanvasInspectorTarget => ({
  kind: 'canonical-node',
  nodeId,
  workspaceScope,
});

describe('useCanvasInteractionStore', () => {
  it('hydrates independent Source appearance and resets one placement to defaults', async () => {
    const { setSourceCardAppearance } = useCanvasInteractionStore.getState();
    setSourceCardAppearance(
      { layoutKey: 'canvas-a', placementId: 'one' },
      { rows: true, color: '#7799AA' }
    );
    setSourceCardAppearance({ layoutKey: 'canvas-a', placementId: 'two' }, { size: true });
    await useCanvasInteractionStore.persist.rehydrate();
    const appearance = (): Record<string, SourceCardAppearance> | undefined =>
      useCanvasInteractionStore.getState().canvasLayouts['canvas-a']?.sourceCardAppearanceByNode;
    expect(appearance()?.one).toMatchObject({ rows: true, size: false, color: '#7799aa' });
    expect(appearance()?.two).toMatchObject({ rows: false, size: true, color: null });
    setSourceCardAppearance({ layoutKey: 'canvas-a', placementId: 'one' }, null);
    expect(appearance()?.one).toBeUndefined();
    expect(appearance()?.two?.size).toBe(true);
  });

  it('retains only explicitly visible card ids for the matching canvas', async () => {
    localStorage.clear();
    useCanvasInteractionStore.setState({ canvasLayouts: {} });
    const { setCanvasCardMetricsVisible } = useCanvasInteractionStore.getState();
    const read = (key: string): readonly string[] | undefined =>
      useCanvasInteractionStore.getState().canvasLayouts[key]?.visibleMetricNodeIds;
    setCanvasCardMetricsVisible({ layoutKey: 'canvas-a', placementId: 'one' }, true);
    setCanvasCardMetricsVisible({ layoutKey: 'canvas-a', placementId: 'two' }, true);
    setCanvasCardMetricsVisible({ layoutKey: 'canvas-b', placementId: 'one' }, true);
    setCanvasCardMetricsVisible({ layoutKey: 'canvas-a', placementId: 'one' }, false);
    await useCanvasInteractionStore.persist.rehydrate();
    expect(read('canvas-a')).toEqual(['two']);
    expect(read('canvas-b')).toEqual(['one']);
    const before = useCanvasInteractionStore.getState();
    setCanvasCardMetricsVisible({ layoutKey: 'unseen', placementId: 'one' }, false);
    setCanvasCardMetricsVisible({ layoutKey: 'canvas-b', placementId: 'one' }, true);
    expect(useCanvasInteractionStore.getState()).toBe(before);
  });

  it('retains an explicit empty layout once so legacy positions cannot return', () => {
    const command = useCanvasInteractionStore.getState().setCanvasNodePositions;
    command(WORKSPACE_KEY, {});
    expect(
      useCanvasInteractionStore.getState().canvasLayouts[WORKSPACE_KEY]?.nodePositions
    ).toEqual({});
    const first = useCanvasInteractionStore.getState();
    command(WORKSPACE_KEY, {});
    expect(useCanvasInteractionStore.getState()).toBe(first);
  });

  it('persists independent references atomically and retains them through every layout command', async () => {
    localStorage.clear();
    useCanvasInteractionStore.setState({ canvasLayouts: {} });
    const commands = useCanvasInteractionStore.getState();
    commands.placeCanvasResourceInstance(
      WORKSPACE_KEY,
      { id: 'first', resourceId: 'model.orders' },
      { x: 120, y: 180 }
    );
    commands.placeCanvasResourceInstance(
      WORKSPACE_KEY,
      { id: 'second', resourceId: 'model.orders' },
      { x: 220, y: 280 }
    );
    commands.setCanvasViewport(WORKSPACE_KEY, { x: 20, y: 40, zoom: 0.8 });
    commands.setCanvasNodePositions(WORKSPACE_KEY, { first: { x: 130, y: 190 } });
    commands.toggleFrozenCanvasNode(WORKSPACE_KEY, 'first');
    commands.setCanvasCardMetricsVisible(
      { layoutKey: 'adapter-a', placementId: 'first', filePlacementLayoutKey: WORKSPACE_KEY },
      true
    );
    commands.setCanvasCardMetricsVisible(
      { layoutKey: 'adapter-b', placementId: 'first', filePlacementLayoutKey: WORKSPACE_KEY },
      true
    );
    commands.setCanvasCardMetricsVisible(
      { layoutKey: 'adapter-a', placementId: 'second', filePlacementLayoutKey: WORKSPACE_KEY },
      true
    );
    commands.setCanvasCardMetricsVisible(
      { layoutKey: 'other-canvas', placementId: 'first', filePlacementLayoutKey: 'another-layout' },
      true
    );
    commands.setCanvasInspectorListOrder({
      workspaceKey: WORKSPACE_KEY,
      nodeId: 'model.orders',
      listId: 'columns',
      orderedIds: ['amount'],
    });
    await useCanvasInteractionStore.persist.rehydrate();
    let layout = useCanvasInteractionStore.getState().canvasLayouts[WORKSPACE_KEY]!;
    expect(layout.resourceInstances).toEqual([
      { id: 'first', resourceId: 'model.orders' },
      { id: 'second', resourceId: 'model.orders' },
    ]);
    expect(layout.nodePositions).toEqual({ first: { x: 130, y: 190 }, second: { x: 220, y: 280 } });
    commands.removeCanvasResourceInstance({ workspaceKey: WORKSPACE_KEY, instanceId: 'first' });
    layout = useCanvasInteractionStore.getState().canvasLayouts[WORKSPACE_KEY]!;
    expect(layout.resourceInstances).toEqual([{ id: 'second', resourceId: 'model.orders' }]);
    expect(layout.nodePositions).toEqual({ second: { x: 220, y: 280 } });
    expect(layout.frozenNodeIds).toEqual([]);
    const layouts = useCanvasInteractionStore.getState().canvasLayouts;
    expect(layouts['adapter-a']?.visibleMetricNodeIds).toEqual(['second']);
    expect(layouts['adapter-b']?.visibleMetricNodeIds).toEqual([]);
    expect(layouts['other-canvas']?.visibleMetricNodeIds).toEqual(['first']);
    expect(layout.viewport).toEqual({ x: 20, y: 40, zoom: 0.8 });
    expect(layout.inspectorListOrdersByNode).toEqual({ 'model.orders': { columns: ['amount'] } });
    const before = useCanvasInteractionStore.getState();
    commands.removeCanvasResourceInstance({
      workspaceKey: WORKSPACE_KEY,
      instanceId: 'model.orders',
    });
    expect(useCanvasInteractionStore.getState()).toBe(before);
    expect(useCanvasInteractionStore.getState().canvasLayouts['other-scope']).toBeUndefined();
  });
  beforeEach(() => {
    localStorage.clear();
    useCanvasInteractionStore.setState({
      _hasHydrated: false,
      executionSelectionIntent: { mode: 'workspace', nodeIds: [] },
      impactOverlayEnabled: false,
      columnLevelLineageEnabled: false,
      canvasLayouts: {},
      inspectorTarget: null,
      inspectorPreferredTabId: null,
      inspectorPreferredTabRequestId: 0,
      contextualWorkbenchId: null,
      contextualWorkbenchOwnerKey: null,
    });
  });

  it('does not rewrite canvas layout storage when node positions are unchanged', () => {
    const initialPositions = {
      node_1: { x: 40, y: 140 },
      node_2: { x: 320, y: 140 },
    };

    useCanvasInteractionStore.getState().setCanvasNodePositions(WORKSPACE_KEY, initialPositions);
    const firstPersistedValue = localStorage.getItem(CANVAS_INTERACTION_STORAGE_KEY);

    useCanvasInteractionStore.getState().setCanvasNodePositions(WORKSPACE_KEY, {
      node_1: { x: 40, y: 140 },
      node_2: { x: 320, y: 140 },
    });

    expect(useCanvasInteractionStore.getState().canvasLayouts[WORKSPACE_KEY]).toEqual({
      viewport: null,
      nodePositions: initialPositions,
    });
    expect(localStorage.getItem(CANVAS_INTERACTION_STORAGE_KEY)).toBe(firstPersistedValue);
  });

  it('updates the reviewed limit even when the roots stay the same', () => {
    const store = useCanvasInteractionStore.getState();
    const nodeIds = ['gc', 'tf', 'all'];
    store.setSelectedNodes(nodeIds);
    const sequential = useCanvasInteractionStore.getState().executionSelectionIntent;
    store.setSelectedNodes(nodeIds, 2);
    const bounded = useCanvasInteractionStore.getState().executionSelectionIntent;
    expect(bounded).not.toBe(sequential);
    expect(bounded).toMatchObject({ nodeIds, maxParallel: 2 });
    store.setSelectedNodes(['gc']);
    expect(useCanvasInteractionStore.getState().executionSelectionIntent).toEqual({
      mode: 'explicit',
      nodeIds: ['gc'],
    });
  });

  it('does not publish a new execution selection snapshot when node identities are unchanged', () => {
    useCanvasInteractionStore.getState().setSelectedNodes(['source.orders', 'model.orders']);
    const selection = useCanvasInteractionStore.getState().executionSelectionIntent;
    const subscriber = vi.fn();
    const unsubscribe = useCanvasInteractionStore.subscribe(subscriber);

    useCanvasInteractionStore.getState().setSelectedNodes(['source.orders', 'model.orders']);

    expect(useCanvasInteractionStore.getState().executionSelectionIntent).toBe(selection);
    expect(subscriber).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('preserves explicit execution intent when the requested set becomes empty', () => {
    useCanvasInteractionStore
      .getState()
      .setExecutionSelectionIntent({ mode: 'explicit', nodeIds: ['model.orders'] });
    useCanvasInteractionStore
      .getState()
      .setExecutionSelectionIntent({ mode: 'explicit', nodeIds: [] });

    expect(useCanvasInteractionStore.getState().executionSelectionIntent).toEqual({
      mode: 'explicit',
      nodeIds: [],
    });
  });

  it('keeps workspace and explicit-empty intent as different atomic snapshots', () => {
    const workspaceIntent = useCanvasInteractionStore.getState().executionSelectionIntent;

    useCanvasInteractionStore
      .getState()
      .setExecutionSelectionIntent({ mode: 'explicit', nodeIds: [] });

    expect(workspaceIntent).toEqual({ mode: 'workspace', nodeIds: [] });
    expect(useCanvasInteractionStore.getState().executionSelectionIntent).toEqual({
      mode: 'explicit',
      nodeIds: [],
    });
  });

  it('marks the store hydrated through the persist lifecycle', async () => {
    expect(useCanvasInteractionStore.getState()._hasHydrated).toBe(false);

    await useCanvasInteractionStore.persist.rehydrate();

    expect(useCanvasInteractionStore.getState()._hasHydrated).toBe(true);
  });

  it('marks a freshly created persisted store hydrated without a manual rehydrate call', async () => {
    vi.resetModules();
    const { useCanvasInteractionStore: freshStore } = await import('./canvasInteractionStore');

    expect(freshStore.getState()._hasHydrated).toBe(true);
  });

  it('keeps node workbench tab preference transient and clears it with inspector selection', () => {
    useCanvasInteractionStore
      .getState()
      .setInspectorTarget(canonicalTarget('source-node'), 'inputs-outputs');

    expect(useCanvasInteractionStore.getState().inspectorTarget).toEqual(
      canonicalTarget('source-node')
    );
    expect(useCanvasInteractionStore.getState().inspectorPreferredTabId).toBe('inputs-outputs');
    expect(useCanvasInteractionStore.getState().inspectorPreferredTabRequestId).toBe(1);

    useCanvasInteractionStore
      .getState()
      .setInspectorTarget(canonicalTarget('source-node'), 'inputs-outputs');
    expect(useCanvasInteractionStore.getState().inspectorPreferredTabRequestId).toBe(2);

    useCanvasInteractionStore.getState().setInspectorTarget(canonicalTarget('model-node'));
    expect(useCanvasInteractionStore.getState().inspectorPreferredTabId).toBeNull();
    expect(useCanvasInteractionStore.getState().inspectorPreferredTabRequestId).toBe(2);

    useCanvasInteractionStore.getState().setInspectorTarget(null);
    expect(useCanvasInteractionStore.getState().inspectorPreferredTabId).toBeNull();
  });

  it('switches mutually exclusive Inspector resources without allocating layout or persisting selection', async () => {
    // File inspection used to pass through executable-definition creation and placement.
    const fileTarget: CanvasInspectorTarget = {
      kind: 'dbt-file-model',
      workspaceScope,
      uniqueId: 'model.demo.orders',
      binding: {
        schemaVersion: 'canvas-authoring-authority-binding.v1',
        canvasId: 'file-canvas',
        authority: { kind: 'dbt-project-files', projectRoot: 'project' },
      },
    };
    const commands = useCanvasInteractionStore.getState();
    commands.setInspectorTarget(canonicalTarget('native'), 'general');
    commands.setInspectorTarget(fileTarget, 'code');
    expect(useCanvasInteractionStore.getState().inspectorTarget).toEqual(fileTarget);
    expect(useCanvasInteractionStore.getState().canvasLayouts).toEqual({});
    expect(useCanvasInteractionStore.getState().executionSelectionIntent).toEqual({
      mode: 'workspace',
      nodeIds: [],
    });
    const persisted = JSON.parse(localStorage.getItem(CANVAS_INTERACTION_STORAGE_KEY)!).state;
    expect(persisted).not.toHaveProperty('inspectorTarget');
    expect(persisted).not.toHaveProperty('inspectorNodeId');
    await useCanvasInteractionStore.persist.rehydrate();
    expect(useCanvasInteractionStore.getState().inspectorTarget).toEqual(fileTarget);
    commands.setInspectorTarget(null);
    expect(useCanvasInteractionStore.getState().inspectorTarget).toBeNull();
    expect(useCanvasInteractionStore.getState().inspectorPreferredTabId).toBeNull();
  });

  it('owns contextual project Code as transient Canvas interaction state', () => {
    useCanvasInteractionStore
      .getState()
      .openContextualWorkbench('project-code', 'dbt-contextual-canvas:sales-canvas');

    expect(useCanvasInteractionStore.getState().contextualWorkbenchId).toBe('project-code');
    expect(useCanvasInteractionStore.getState().contextualWorkbenchOwnerKey).toBe(
      'dbt-contextual-canvas:sales-canvas'
    );
    expect(localStorage.getItem(CANVAS_INTERACTION_STORAGE_KEY)).not.toContain(
      'contextualWorkbenchId'
    );
    expect(localStorage.getItem(CANVAS_INTERACTION_STORAGE_KEY)).not.toContain(
      'contextualWorkbenchOwnerKey'
    );

    useCanvasInteractionStore.getState().closeContextualWorkbench();

    expect(useCanvasInteractionStore.getState().contextualWorkbenchId).toBeNull();
    expect(useCanvasInteractionStore.getState().contextualWorkbenchOwnerKey).toBeNull();
  });

  it('persists Source Inspector list order without changing graph layout facts', () => {
    useCanvasInteractionStore.getState().setCanvasNodePositions(WORKSPACE_KEY, {
      source_node: { x: 40, y: 140 },
    });

    useCanvasInteractionStore
      .getState()
      .setCanvasInspectorListOrder({
        workspaceKey: WORKSPACE_KEY,
        nodeId: 'source_node',
        listId: 'columns',
        orderedIds: ['amount', 'order_id', 'customer'],
      });
    useCanvasInteractionStore
      .getState()
      .setCanvasInspectorListOrder({
        workspaceKey: WORKSPACE_KEY,
        nodeId: 'source_node',
        listId: 'outputs',
        orderedIds: ['output:edge-model-2', 'output:edge-model-1'],
      });

    expect(useCanvasInteractionStore.getState().canvasLayouts[WORKSPACE_KEY]).toEqual({
      viewport: null,
      nodePositions: { source_node: { x: 40, y: 140 } },
      inspectorListOrdersByNode: {
        source_node: {
          columns: ['amount', 'order_id', 'customer'],
          outputs: ['output:edge-model-2', 'output:edge-model-1'],
        },
      },
    });
    expect(localStorage.getItem(CANVAS_INTERACTION_STORAGE_KEY)).toContain(
      'inspectorListOrdersByNode'
    );
  });

  it('does not rewrite Inspector order storage when identities are unchanged', () => {
    const state = useCanvasInteractionStore.getState();
    state.setCanvasInspectorListOrder({
      workspaceKey: WORKSPACE_KEY,
      nodeId: 'source_node',
      listId: 'columns',
      orderedIds: ['order_id', 'customer'],
    });
    const firstPersistedValue = localStorage.getItem(CANVAS_INTERACTION_STORAGE_KEY);

    state.setCanvasInspectorListOrder({
      workspaceKey: WORKSPACE_KEY,
      nodeId: 'source_node',
      listId: 'columns',
      orderedIds: ['order_id', 'customer'],
    });

    expect(localStorage.getItem(CANVAS_INTERACTION_STORAGE_KEY)).toBe(firstPersistedValue);
  });

  it('toggles frozen canvas nodes per workspace without changing node positions', () => {
    useCanvasInteractionStore.getState().setCanvasNodePositions(WORKSPACE_KEY, {
      source_node: { x: 40, y: 140 },
    });

    const state = useCanvasInteractionStore.getState();
    state.toggleFrozenCanvasNode(WORKSPACE_KEY, 'source_node');

    expect(useCanvasInteractionStore.getState().canvasLayouts[WORKSPACE_KEY]).toEqual({
      viewport: null,
      nodePositions: {
        source_node: { x: 40, y: 140 },
      },
      frozenNodeIds: ['source_node'],
    });

    state.toggleFrozenCanvasNode(WORKSPACE_KEY, 'source_node');

    expect(useCanvasInteractionStore.getState().canvasLayouts[WORKSPACE_KEY]).toEqual({
      viewport: null,
      nodePositions: {
        source_node: { x: 40, y: 140 },
      },
      frozenNodeIds: [],
    });
  });
});
