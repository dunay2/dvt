/** Owned concern: compose Canvas route stores without becoming a replacement aggregate store. */
import { useCallback, useMemo } from 'react';
import { useAuthorizationStore, type UserPermissions } from '../../stores/authorizationStore';
import { useCanvasInteractionStore } from '../../stores/canvasInteractionStore';
import {
  isCanvasInspectorScopeCurrent,
  type CanvasInspectorRequest,
  type CanvasInspectorTarget,
  type CanvasInspectorWorkspaceScope,
} from '../../stores/canvasInspectorTarget';
import { useExecutionStore } from '../../stores/executionStore';
import { useSessionStore } from '../../stores/sessionStore';
import { useUiLayoutStore } from '../../stores/uiLayoutStore';
import type { CanvasHexColor } from './canvasPalette';
import type { CanvasExecutionSelectionIntent } from '../../types/canvasExecutionSelection';

const EMPTY_PERSISTED_NODE_POSITIONS: Record<string, { x: number; y: number }> = {};
const EMPTY_FROZEN_NODE_IDS: readonly string[] = [];

type SetInspectorTarget = ReturnType<
  typeof useCanvasInteractionStore.getState
>['setInspectorTarget'];

function setScopedCanvasInspectorNode(
  setTarget: SetInspectorTarget,
  scope: CanvasInspectorWorkspaceScope,
  request: CanvasInspectorRequest | null,
  preferredTabId?: string | null
): boolean {
  if (!isCanvasInspectorScopeCurrent(scope, useSessionStore.getState())) return false;
  const resource =
    typeof request === 'string' ? { kind: 'canonical-node' as const, nodeId: request } : request;
  setTarget(resource == null ? null : { ...resource, workspaceScope: scope }, preferredTabId);
  return true;
}

/** Align an existing Inspector selection after Model admission, preserving panel visibility. */
export function syncCanvasInspectedModel(
  scope: CanvasInspectorWorkspaceScope | undefined,
  nodeId: string
): void {
  if (scope == null) return;
  const { inspectorTarget, setInspectorTarget } = useCanvasInteractionStore.getState();
  if (
    inspectorTarget == null ||
    !isCanvasInspectorScopeCurrent(inspectorTarget.workspaceScope, scope)
  )
    return;
  if (inspectorTarget.kind === 'canonical-node' && inspectorTarget.nodeId === nodeId) return;
  setScopedCanvasInspectorNode(setInspectorTarget, inspectorTarget.workspaceScope, nodeId);
}

type CanvasStoreFacade = {
  _hasHydrated: boolean;
  focusMode: boolean;
  selectedTenant: string;
  selectedProject: string;
  selectedEnvironment: string;
  selectedNodes: string[];
  executionSelectionIntent: CanvasExecutionSelectionIntent;
  setSelectedNodes: ReturnType<typeof useCanvasInteractionStore.getState>['setSelectedNodes'];
  setExecutionSelectionIntent: ReturnType<
    typeof useCanvasInteractionStore.getState
  >['setExecutionSelectionIntent'];
  inspectorNodeId: string | null;
  inspectorTarget: CanvasInspectorTarget | null;
  inspectorPreferredTabId: string | null;
  inspectorPreferredTabRequestId: number;
  setInspectorNode: (
    request: CanvasInspectorRequest | null,
    preferredTabId?: string | null
  ) => boolean;
  impactOverlayEnabled: boolean;
  toggleImpactOverlay: () => void;
  columnLevelLineageEnabled: boolean;
  toggleColumnLevelLineage: () => void;
  setCurrentPlan: (plan: ReturnType<typeof useExecutionStore.getState>['currentPlan']) => void;
  setCurrentRun: (run: ReturnType<typeof useExecutionStore.getState>['currentRun']) => void;
  currentPlan: ReturnType<typeof useExecutionStore.getState>['currentPlan'];
  currentRun: ReturnType<typeof useExecutionStore.getState>['currentRun'];
  closeContextualWorkbench: ReturnType<
    typeof useCanvasInteractionStore.getState
  >['closeContextualWorkbench'];
  userPermissions: UserPermissions;
  showBottomDrawer: () => void;
  inspectorPanelVisible: boolean;
  gridSize: number;
  canvasPalette: CanvasHexColor;
  setGridSize: (size: number) => void;
  setCanvasPalette: (palette: CanvasHexColor) => void;
  canvasGridVisible: boolean;
  canvasGridColor: CanvasHexColor;
  canvasSnapToGrid: boolean;
  setCanvasGridVisible: (visible: boolean) => void;
  setCanvasGridColor: (color: CanvasHexColor) => void;
  setCanvasSnapToGrid: (enabled: boolean) => void;
  canvasLayouts: ReturnType<typeof useCanvasInteractionStore.getState>['canvasLayouts'];
  setCanvasViewport: ReturnType<typeof useCanvasInteractionStore.getState>['setCanvasViewport'];
  setCanvasNodePositions: ReturnType<
    typeof useCanvasInteractionStore.getState
  >['setCanvasNodePositions'];
  toggleFrozenCanvasNode: ReturnType<
    typeof useCanvasInteractionStore.getState
  >['toggleFrozenCanvasNode'];
};

export type CanvasStoreView = CanvasStoreFacade & {
  selectedNodeIds: string[];
  workspaceLayoutKey: string;
  persistedNodePositions: Record<string, { x: number; y: number }>;
  frozenNodeIds: ReadonlySet<string>;
  hideInspectorPanel: () => void;
  showInspectorPanel: () => void;
  toggleInspectorPanel: () => void;
};

export function useCanvasStoreFacade(): CanvasStoreView {
  const _hasHydrated = useCanvasInteractionStore((state) => state._hasHydrated);
  const focusMode = useUiLayoutStore((state) => state.focusMode);
  const selectedTenant = useSessionStore((state) => state.tenantId);
  const selectedProject = useSessionStore((state) => state.projectId);
  const selectedEnvironment = useSessionStore((state) => state.environmentId);
  const executionSelectionIntent = useCanvasInteractionStore(
    (state) => state.executionSelectionIntent
  );
  const selectedNodes = executionSelectionIntent.nodeIds;
  const setSelectedNodes = useCanvasInteractionStore((state) => state.setSelectedNodes);
  const setExecutionSelectionIntent = useCanvasInteractionStore(
    (state) => state.setExecutionSelectionIntent
  );
  const selection = useCanvasInspectorSelection(
    selectedTenant,
    selectedProject,
    selectedEnvironment
  );
  const impactOverlayEnabled = useCanvasInteractionStore((state) => state.impactOverlayEnabled);
  const toggleImpactOverlay = useCanvasInteractionStore((state) => state.toggleImpactOverlay);
  const columnLevelLineageEnabled = useCanvasInteractionStore(
    (state) => state.columnLevelLineageEnabled
  );
  const toggleColumnLevelLineage = useCanvasInteractionStore(
    (state) => state.toggleColumnLevelLineage
  );
  const setCurrentPlan = useExecutionStore((state) => state.setCurrentPlan);
  const setCurrentRun = useExecutionStore((state) => state.setCurrentRun);
  const currentPlan = useExecutionStore((state) => state.currentPlan);
  const currentRun = useExecutionStore((state) => state.currentRun);
  const closeContextualWorkbench = useCanvasInteractionStore(
    (state) => state.closeContextualWorkbench
  );
  const userPermissions = useAuthorizationStore((state) => state.userPermissions);
  const showBottomDrawer = useUiLayoutStore((state) => state.showBottomDrawer);
  const workspaceLayoutKey = `${selectedTenant}::${selectedProject}::${selectedEnvironment}`;
  const inspector = useCanvasInspectorPanel();
  const appearance = useCanvasAppearance();
  const layout = useCanvasWorkspaceLayout(workspaceLayoutKey);

  return {
    _hasHydrated,
    focusMode,
    selectedTenant,
    selectedProject,
    selectedEnvironment,
    selectedNodes,
    executionSelectionIntent,
    setSelectedNodes,
    setExecutionSelectionIntent,
    ...selection,
    impactOverlayEnabled,
    toggleImpactOverlay,
    columnLevelLineageEnabled,
    toggleColumnLevelLineage,
    setCurrentPlan,
    setCurrentRun,
    currentPlan,
    currentRun,
    closeContextualWorkbench,
    userPermissions,
    showBottomDrawer,
    selectedNodeIds: selectedNodes,
    ...inspector,
    ...appearance,
    ...layout,
  };
}

function useCanvasAppearance(): Pick<
  CanvasStoreView,
  | 'gridSize'
  | 'canvasPalette'
  | 'setGridSize'
  | 'setCanvasPalette'
  | 'canvasGridVisible'
  | 'canvasGridColor'
  | 'canvasSnapToGrid'
  | 'setCanvasGridVisible'
  | 'setCanvasGridColor'
  | 'setCanvasSnapToGrid'
> {
  const gridSize = useUiLayoutStore((state) => state.gridSize);
  const canvasPalette = useUiLayoutStore((state) => state.canvasPalette);
  const setGridSize = useUiLayoutStore((state) => state.setGridSize);
  const setCanvasPalette = useUiLayoutStore((state) => state.setCanvasPalette);
  const canvasGridVisible = useUiLayoutStore((state) => state.canvasGridVisible);
  const canvasGridColor = useUiLayoutStore((state) => state.canvasGridColor);
  const canvasSnapToGrid = useUiLayoutStore((state) => state.canvasSnapToGrid);
  const setCanvasGridVisible = useUiLayoutStore((state) => state.setCanvasGridVisible);
  const setCanvasGridColor = useUiLayoutStore((state) => state.setCanvasGridColor);
  const setCanvasSnapToGrid = useUiLayoutStore((state) => state.setCanvasSnapToGrid);
  return {
    gridSize,
    canvasPalette,
    setGridSize,
    setCanvasPalette,
    canvasGridVisible,
    canvasGridColor,
    canvasSnapToGrid,
    setCanvasGridVisible,
    setCanvasGridColor,
    setCanvasSnapToGrid,
  };
}

function useCanvasInspectorPanel(): Pick<
  CanvasStoreView,
  'inspectorPanelVisible' | 'hideInspectorPanel' | 'showInspectorPanel' | 'toggleInspectorPanel'
> {
  const showInspectorPanelStore = useUiLayoutStore((state) => state.showInspectorPanel);
  const hideInspectorPanelStore = useUiLayoutStore((state) => state.hideInspectorPanel);
  const toggleInspectorPanel = useUiLayoutStore((state) => state.toggleInspectorPanel);
  const inspectorPanelVisible = useUiLayoutStore((state) => state.inspectorPanelVisible);
  const hideInspectorPanel = useCallback(() => {
    if (inspectorPanelVisible) {
      hideInspectorPanelStore();
    }
  }, [hideInspectorPanelStore, inspectorPanelVisible]);

  const showInspectorPanel = useCallback(() => {
    if (!inspectorPanelVisible) {
      showInspectorPanelStore();
    }
  }, [inspectorPanelVisible, showInspectorPanelStore]);

  return { inspectorPanelVisible, hideInspectorPanel, showInspectorPanel, toggleInspectorPanel };
}

function useCanvasWorkspaceLayout(
  workspaceLayoutKey: string
): Pick<
  CanvasStoreView,
  | 'canvasLayouts'
  | 'setCanvasViewport'
  | 'setCanvasNodePositions'
  | 'toggleFrozenCanvasNode'
  | 'workspaceLayoutKey'
  | 'persistedNodePositions'
  | 'frozenNodeIds'
> {
  const canvasLayouts = useCanvasInteractionStore((state) => state.canvasLayouts);
  const setCanvasViewport = useCanvasInteractionStore((state) => state.setCanvasViewport);
  const setCanvasNodePositions = useCanvasInteractionStore((state) => state.setCanvasNodePositions);
  const toggleFrozenCanvasNode = useCanvasInteractionStore((state) => state.toggleFrozenCanvasNode);

  const workspaceCanvasLayout = canvasLayouts[workspaceLayoutKey];
  const frozenNodeIdsSource = workspaceCanvasLayout?.frozenNodeIds ?? EMPTY_FROZEN_NODE_IDS;
  const frozenNodeIds = useMemo(() => new Set(frozenNodeIdsSource), [frozenNodeIdsSource]);

  return {
    canvasLayouts,
    setCanvasViewport,
    setCanvasNodePositions,
    toggleFrozenCanvasNode,
    workspaceLayoutKey,
    persistedNodePositions: workspaceCanvasLayout?.nodePositions ?? EMPTY_PERSISTED_NODE_POSITIONS,
    frozenNodeIds,
  };
}

function useCanvasInspectorSelection(
  selectedTenant: string,
  selectedProject: string,
  selectedEnvironment: string
): Pick<
  CanvasStoreView,
  | 'inspectorNodeId'
  | 'inspectorTarget'
  | 'inspectorPreferredTabId'
  | 'inspectorPreferredTabRequestId'
  | 'setInspectorNode'
> {
  const storedInspectorTarget = useCanvasInteractionStore((state) => state.inspectorTarget);
  const workspaceScope = useMemo(
    () => ({
      tenantId: selectedTenant,
      projectId: selectedProject,
      environmentId: selectedEnvironment,
    }),
    [selectedTenant, selectedProject, selectedEnvironment]
  );
  const inspectorTarget = isCanvasInspectorScopeCurrent(
    storedInspectorTarget?.workspaceScope,
    workspaceScope
  )
    ? storedInspectorTarget
    : null;
  const inspectorNodeId =
    inspectorTarget?.kind === 'canonical-node' ? inspectorTarget.nodeId : null;
  const inspectorPreferredTabId = useCanvasInteractionStore(
    (state) => state.inspectorPreferredTabId
  );
  const inspectorPreferredTabRequestId = useCanvasInteractionStore(
    (state) => state.inspectorPreferredTabRequestId
  );
  const setInspectorTarget = useCanvasInteractionStore((state) => state.setInspectorTarget);
  const setInspectorNode = useCallback(
    (request: CanvasInspectorRequest | null, preferredTabId?: string | null) =>
      setScopedCanvasInspectorNode(setInspectorTarget, workspaceScope, request, preferredTabId),
    [workspaceScope, setInspectorTarget]
  );
  return {
    inspectorNodeId,
    inspectorTarget,
    inspectorPreferredTabId,
    inspectorPreferredTabRequestId,
    setInspectorNode,
  };
}
