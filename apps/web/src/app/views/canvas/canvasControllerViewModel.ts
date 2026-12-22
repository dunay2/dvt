/** Owned concern: bind Canvas commands and lifecycle state to the shell context DTO. */
import { buildCanvasShellViewModel, type CanvasShellViewModelArgs } from './canvasShellViewModel';
import type { useCanvasExecutionActions } from './useCanvasExecutionActions';
import type { useCanvasGraphHandlers } from './useCanvasGraphHandlers';
import type { useCanvasLayoutPersistence } from './useCanvasLayoutPersistence';
import type { useCanvasMutationHandlers } from './useCanvasMutationHandlers';
import type { useCanvasExecutionSelectionRecovery } from './useCanvasExecutionSelectionRecovery';

type CanvasControllerViewModelArgs = CanvasShellViewModelArgs &
  Readonly<{
    persistence: ReturnType<typeof useCanvasLayoutPersistence>;
    mutationHandlers: ReturnType<typeof useCanvasMutationHandlers>;
    graphHandlers: ReturnType<typeof useCanvasGraphHandlers>;
    executionActions: ReturnType<typeof useCanvasExecutionActions>;
    executionSelectionRecovery: ReturnType<typeof useCanvasExecutionSelectionRecovery>;
    handleImpactFocusNodeChange: (nodeId: string | null) => void;
  }>;
function buildCanvasInteractionViewModel(args: CanvasControllerViewModelArgs) {
  const {
    environment: { store },
    persistence,
    mutationHandlers,
    graphHandlers,
    overlayModel,
    authoringRuntime: { handleCreateCanvasDocument },
    readModel,
  } = args;

  return {
    onNodesChange: mutationHandlers.handleNodesChange,
    onEdgesChange: readModel.handleEdgesChange,
    onConnect: graphHandlers.onConnect,
    onReconnect: graphHandlers.onReconnect,
    onSetEdgeExecutionGate: graphHandlers.setExecutionGate,
    viewport: persistence.viewport,
    handleViewportChange: persistence.handleViewportChange,
    handleNodeDragStop: persistence.handleNodeDragStop,
    handleDrop: graphHandlers.handleDrop,
    handleInstantiateNode: graphHandlers.handleInstantiateNode,
    handleInspectNode: graphHandlers.handleInspectNode,
    handleDragOver: graphHandlers.handleDragOver,
    handleToggleFrozenNode: (nodeId: string) =>
      store.toggleFrozenCanvasNode(store.workspaceLayoutKey, nodeId),
    handleCreateAuthoringNode: graphHandlers.handleCreateAuthoringNode,
    handleDuplicateNode: graphHandlers.handleDuplicateNode,
    handleToggleNodeSelection: graphHandlers.handleToggleNodeSelection,
    handleRemoveNode: graphHandlers.handleRemoveNode,
    handleCreateCanvasDocument,
    handleSelectCanvasDocument: args.authoringRuntime.handleSelectCanvasDocument,
    ...(args.authoringRuntime.flowRevision && { flowRevision: args.authoringRuntime.flowRevision }),
    ...(args.authoringRuntime.projectRemoval && {
      projectRemoval: args.authoringRuntime.projectRemoval,
    }),
    handleExportProjectSnapshot: args.authoringRuntime.handleExportProjectSnapshot,
    handleImportProjectSnapshotFile: args.authoringRuntime.handleImportProjectSnapshotFile,
    adoptSourceRevision: mutationHandlers.adoptSourceRevision,
    handleSourceImportComplete: mutationHandlers.handleSourceImportComplete,
    importedNodeFocusIds: mutationHandlers.importedNodeFocusIds,
    handleImportedNodeFocusComplete: mutationHandlers.handleImportedNodeFocusComplete,
    handleImpactFocusNodeChange: args.handleImpactFocusNodeChange,
    hideInspectorPanel: store.hideInspectorPanel,
    showInspectorPanel: store.showInspectorPanel,
    handleAutoLayout: graphHandlers.handleAutoLayout,
    handleToggleCostOverlay: overlayModel.handleToggleCostOverlay,
    toggleImpactOverlay: store.toggleImpactOverlay,
    toggleColumnLevelLineage: store.toggleColumnLevelLineage,
    setGridSize: store.setGridSize,
    setCanvasPalette: store.setCanvasPalette,
    setCanvasGridVisible: store.setCanvasGridVisible,
    setCanvasGridColor: store.setCanvasGridColor,
    setCanvasSnapToGrid: store.setCanvasSnapToGrid,
    exclusiveOverlayMode: overlayModel.exclusiveOverlayMode,
    canUseCostOverlay: overlayModel.canUseCostOverlay,
    impactOverlayEnabled: store.impactOverlayEnabled,
    columnLevelLineageEnabled: store.columnLevelLineageEnabled,
  };
}

function buildCanvasExecutionViewModel(args: CanvasControllerViewModelArgs) {
  const {
    environment: { store },
    executionActions,
  } = args;

  return {
    handlePreviewExecutionPlan: executionActions.handlePreviewExecutionPlan,
    handleStartRun: executionActions.handleStartRun,
    canPlanGraph: executionActions.canPlanGraph,
    canStartRun: executionActions.canStartRun,
    planRunReadiness: executionActions.planRunReadiness,
    runSubmission: executionActions.runSubmission,
    latestPreviewOutcome: executionActions.latestPreviewOutcome,
    isCurrentPlanStale: executionActions.isCurrentPlanStale,
    planModalOpen: executionActions.planModalOpen,
    setPlanModalOpen: executionActions.setPlanModalOpen,
    currentPlan: store.currentPlan,
    executionSelectionRecovery: args.executionSelectionRecovery.model,
    executionSelectionRecoveryCommands: args.executionSelectionRecovery.commands,
  };
}

function buildCanvasDraftViewModel(args: CanvasControllerViewModelArgs) {
  const {
    authoringRuntime: {
      draftSession,
      draftAuthTransportPosture,
      draftAccessPosture,
      draftSaveStatus,
      draftAccessMode,
      draftCapabilityReason,
      draftFormatError,
      draftFormatMeta,
      reloadLatestDraft,
      isMissingRemoteDraft,
      isStaleDraftConflict,
      hasDraftProjectionGap,
      draftRecoveryReason,
      draftStatusState,
      canExportProjectSnapshot,
      canImportProjectSnapshot,
    },
  } = args;

  return {
    draftSaveStatus,
    flushDraftForExecution: args.authoringRuntime.flushDraftForExecution,
    draftAuthTransportPosture,
    draftAccessPosture,
    draftAccessMode,
    draftCapabilityReason,
    draftFormatError,
    draftFormatMeta,
    draftRecoveryReason,
    draftStatusState,
    canExportProjectSnapshot,
    canImportProjectSnapshot,
    acknowledgedDraft: draftSession.baseline.record,
    persistedDraft:
      draftSession.syncState === 'editing' &&
      draftSession.draftRevision === draftSession.baseline.record?.revision
        ? draftSession.baseline.record
        : null,
    draftConflictRevision:
      draftSession.syncState === 'conflict' ? draftSession.draftRevision : null,
    hasStaleDraftVersion: isStaleDraftConflict,
    hasMissingRemoteDraft: isMissingRemoteDraft,
    hasDraftProjectionGap,
    reloadLatestDraft,
  };
}

export function buildCanvasControllerViewModel(args: CanvasControllerViewModelArgs) {
  return {
    ...buildCanvasShellViewModel(args),
    ...buildCanvasInteractionViewModel(args),
    ...buildCanvasExecutionViewModel(args),
    ...buildCanvasDraftViewModel(args),
  };
}
