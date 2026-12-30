/**
 * Owned concern: build the route-owned CanvasShell contract from controller and route posture.
 */
import { useCallback, useMemo } from 'react';
import { resolveActiveProjectCanvasId } from './canvasProjectCanvasLifecycle';
import { buildCanvasShellChromeCommands } from './canvasShellChromeCommandsBuilder';
import { buildCanvasShellGraphCommands } from './canvasShellGraphCommandsBuilder';
import { buildCanvasShellGraph } from './canvasShellGraphBuilder';
import { buildCanvasShellLayout } from './canvasShellLayoutBuilder';
import { buildCanvasShellPanels } from './canvasShellPanelsBuilder';
import { buildCanvasShellChromeState } from './canvasShellChromeStateBuilder';
import type {
  CanvasShellChromeCommandsBuilderArgs,
  CanvasShellGraphBuilderArgs,
  CanvasShellGraphCommandsBuilderArgs,
  CanvasShellLayoutBuilderArgs,
  CanvasShellPanelsBuilderArgs,
  CanvasShellRouteComposerArgs,
  CanvasShellChromeStateBuilderArgs,
} from './canvasShellBuilder.types';
import type { CanvasShellProps } from './canvasShell.types';

function buildCanvasShellLayoutArgs({
  controller,
  routeViewState,
}: CanvasShellRouteComposerArgs): CanvasShellLayoutBuilderArgs {
  return {
    layoutState: {
      focusMode: controller.focusMode,
      inspectorPanelVisible: controller.inspectorPanelVisible,
      canOpenSourceImport: controller.canOpenSourceImport,
      canvasSurfaceStrategy: controller.canvasSurfaceStrategy,
    },
    recoveryCommands: {
      reloadLatestDraft: controller.reloadLatestDraft,
      refetchDraftAfterAuthRefresh: () => {
        controller.reloadLatestDraft();
      },
    },
    authoringCommands: {
      handleCreateCanvasDocument: controller.handleCreateCanvasDocument,
    },
    routePresentation: {
      presentationState: routeViewState.presentationState,
      workspaceScope: routeViewState.workspaceScope,
      draftAccessPosture: routeViewState.draftAccessPosture,
      startupBlockState: routeViewState.startupBlockState,
      draftTransportError: routeViewState.draftTransportError,
      workbenchErrorMessage: routeViewState.workbenchErrorMessage,
      canvasDocument: routeViewState.canvasDocument,
      canCreateCanvasDocument: routeViewState.canCreateCanvasDocument,
      draftSaveStatus: routeViewState.draftSaveStatus,
      availableCanvasKinds: routeViewState.availableCanvasKinds,
      readOnlyState: routeViewState.readOnlyState,
    },
  };
}

function buildCanvasShellPanelsArgs({
  controller,
  routeViewState,
}: CanvasShellRouteComposerArgs): CanvasShellPanelsBuilderArgs {
  return {
    panelState: {
      inspectorNode: controller.inspectorNode,
      planRunReadiness: controller.planRunReadiness,
      flowRevision: controller.flowRevision,
      persistedDraft: controller.persistedDraft,
      inspectorTarget: controller.inspectorTarget,
      inspectorPreferredTabId: controller.inspectorPreferredTabId,
      inspectorPreferredTabRequestId: controller.inspectorPreferredTabRequestId,
      inspectorGraphNodes: controller.inspectorGraphNodes,
      inspectorGraphEdges: controller.inspectorGraphEdges,
      canEditInspectorNode:
        controller.canEditInspectorNode && routeViewState.effectiveUserPermissions.canEditEdges,
      applyNodeDraft: controller.applyNodeDraft,
      applyInspectorNodeDraft: controller.applyInspectorNodeDraft,
      setInstanceSource: controller.setInstanceSource,
      activeRunId: controller.activeRunId,
      registeredPlugins: controller.registeredPlugins,
      runtimeCapabilities: controller.runtimeCapabilities,
      importedNodeFocusIds: controller.importedNodeFocusIds,
      executionEnvironmentOptions: controller.executionEnvironmentOptions,
    },
    userPermissions: routeViewState.effectiveUserPermissions,
    routePresentation: {
      workspaceScope: routeViewState.workspaceScope,
      canvasDocument: routeViewState.canvasDocument,
      canvasDocuments: routeViewState.canvasDocuments,
      activeCanvasId: routeViewState.activeCanvasId,
      availableCanvasKinds: routeViewState.availableCanvasKinds,
    },
  };
}

function buildCanvasShellGraphArgs({
  controller,
}: CanvasShellRouteComposerArgs): CanvasShellGraphBuilderArgs {
  return {
    graphState: {
      nodesWithImpact: controller.nodesWithImpact,
      edges: controller.edges,
      nodeTypes: controller.nodeTypes,
      gridSize: controller.gridSize,
      canvasPalette: controller.canvasPalette,
      canvasGridVisible: controller.canvasGridVisible,
      canvasGridColor: controller.canvasGridColor,
      canvasSnapToGrid: controller.canvasSnapToGrid,
      viewport: controller.viewport,
      frozenNodeIds: controller.frozenNodeIds,
    },
  };
}

function buildCanvasShellChromeStateArgs({
  controller,
  routeViewState,
}: CanvasShellRouteComposerArgs): CanvasShellChromeStateBuilderArgs {
  return {
    chromeStateSource: {
      canPlanGraph: controller.canPlanGraph,
      canStartRun: controller.canStartRun,
      canExportProjectSnapshot: controller.canExportProjectSnapshot,
      canImportProjectSnapshot: controller.canImportProjectSnapshot,
      planRunReadiness: controller.planRunReadiness,
      executionSelectionRecovery: controller.executionSelectionRecovery,
      exclusiveOverlayMode: controller.exclusiveOverlayMode,
      canUseCostOverlay: controller.canUseCostOverlay,
      impactOverlayEnabled: controller.impactOverlayEnabled,
      columnLevelLineageEnabled: controller.columnLevelLineageEnabled,
    },
    routePresentation: {
      presentationState: routeViewState.presentationState,
    },
  };
}

function buildCanvasShellGraphCommandsArgs({
  controller,
}: CanvasShellRouteComposerArgs): CanvasShellGraphCommandsBuilderArgs {
  return {
    graphCommands: {
      onNodesChange: controller.onNodesChange,
      handleNodeDragStop: controller.handleNodeDragStop,
      onEdgesChange: controller.onEdgesChange,
      onConnect: controller.onConnect,
      onReconnect: controller.onReconnect,
      onSetEdgeExecutionGate: controller.onSetEdgeExecutionGate,
      handleViewportChange: controller.handleViewportChange,
      handleDrop: controller.handleDrop,
      handleInspectNode: controller.handleInspectNode,
      handleRemoveNode: controller.handleRemoveNode,
      handleDragOver: controller.handleDragOver,
      handleToggleFrozenNode: controller.handleToggleFrozenNode,
      handleCreateAuthoringNode: controller.handleCreateAuthoringNode,
      handleSourceImportComplete: controller.handleSourceImportComplete,
      handleImportedNodeFocusComplete: controller.handleImportedNodeFocusComplete,
      handleImpactFocusNodeChange: controller.handleImpactFocusNodeChange,
    },
  };
}

function buildCanvasShellChromeCommandsArgs({
  controller,
}: CanvasShellRouteComposerArgs): CanvasShellChromeCommandsBuilderArgs {
  return {
    chromeCommands: {
      hideInspectorPanel: controller.hideInspectorPanel,
      showInspectorPanel: controller.showInspectorPanel,
      handleAutoLayout: controller.handleAutoLayout,
      handleToggleCostOverlay: controller.handleToggleCostOverlay,
      toggleImpactOverlay: controller.toggleImpactOverlay,
      toggleColumnLevelLineage: controller.toggleColumnLevelLineage,
      setGridSize: controller.setGridSize,
      setCanvasPalette: controller.setCanvasPalette,
      canvasGridVisible: controller.canvasGridVisible,
      canvasSnapToGrid: controller.canvasSnapToGrid,
      setCanvasGridVisible: controller.setCanvasGridVisible,
      setCanvasGridColor: controller.setCanvasGridColor,
      setCanvasSnapToGrid: controller.setCanvasSnapToGrid,
      handleExportProjectSnapshot: controller.handleExportProjectSnapshot,
      handleImportProjectSnapshotFile: controller.handleImportProjectSnapshotFile,
      reloadLatestDraft: controller.reloadLatestDraft,
      handlePreviewExecutionPlan: controller.handlePreviewExecutionPlan,
      handleStartRun: controller.handleStartRun,
      executionSelectionRecoveryCommands: controller.executionSelectionRecoveryCommands,
    },
  };
}

function getAddCanvasCommand(
  kind: string | undefined,
  available: boolean,
  create: CanvasShellRouteComposerArgs['controller']['handleCreateCanvasDocument']
) {
  if (kind == null || !available) return undefined;
  return (title: string) => create({ kind, title, mode: 'create_new' });
}

export function useCanvasShellCanvasCommands({
  controller,
  routeViewState,
}: CanvasShellRouteComposerArgs): CanvasShellProps['canvasCommands'] {
  const { handleCreateCanvasDocument, handleSelectCanvasDocument } = controller;
  const kind = routeViewState.canvasDocument?.kind;
  const draft = controller.persistedDraft?.draft;
  const synchronizing =
    controller.canAddCanvasDocument &&
    resolveActiveProjectCanvasId(draft) !== routeViewState.activeCanvasId;
  const saving = routeViewState.draftSaveStatus === 'saving' || synchronizing;
  const available =
    controller.canAddCanvasDocument &&
    routeViewState.effectiveUserPermissions.canEditEdges &&
    !routeViewState.draftAccessPosture.mutationBlocked &&
    !saving;
  const onAddCanvas = useMemo(
    () => getAddCanvasCommand(kind, available, handleCreateCanvasDocument),
    [kind, available, handleCreateCanvasDocument]
  );
  const onSelectCanvas = useCallback(
    (...args: Parameters<typeof handleSelectCanvasDocument>) => {
      void handleSelectCanvasDocument(...args);
    },
    [handleSelectCanvasDocument]
  );
  return {
    onAddCanvas,
    onSelectCanvas: available ? onSelectCanvas : undefined,
    projectRemoval: available ? controller.projectRemoval : undefined,
    flowRevision: available ? controller.flowRevision : undefined,
    documentPending: saving && !routeViewState.draftAccessPosture.mutationBlocked,
    documentMembers: draft?.nodeIds,
  };
}

export function buildCanvasShellProps(
  args: CanvasShellRouteComposerArgs,
  canvasCommands: CanvasShellProps['canvasCommands']
): CanvasShellProps {
  return {
    layout: buildCanvasShellLayout(buildCanvasShellLayoutArgs(args)),
    panels: buildCanvasShellPanels(buildCanvasShellPanelsArgs(args)),
    graph: buildCanvasShellGraph(buildCanvasShellGraphArgs(args)),
    chromeState: buildCanvasShellChromeState(buildCanvasShellChromeStateArgs(args)),
    graphCommands: buildCanvasShellGraphCommands(buildCanvasShellGraphCommandsArgs(args)),
    chromeCommands: buildCanvasShellChromeCommands(buildCanvasShellChromeCommandsArgs(args)),
    prepareModelPreview: args.controller.flushDraftForExecution,
    canvasCommands,
  };
}
