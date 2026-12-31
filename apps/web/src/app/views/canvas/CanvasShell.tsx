/**
 * Owned concern: compose the Canvas shell from route-owned presentation contracts.
 * @baseline GH-3765: Code owns file import and the rail owns project context.
 * @decision Compose existing guarded sessions and route-owned commands without duplicate dialogs.
 * @consequence Import returns focus to Code; project navigation never authors graph state.
 * @version 1.0.0
 */
import { useCallback, useState } from 'react';
import { ResizablePanelGroup } from '../../components/ui/resizable';
import { DbtProjectImportDialog } from '../../components/dbtProjectImport/DbtProjectImportDialog';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasShellMainPanel } from './CanvasShellMainPanel';
import { CanvasShellMainPanelFrame } from './CanvasShellMainPanelFrame';
import { resolveCanvasExplorerCopy } from './explorer/canvasExplorerCopy';
import { CanvasOperationalDrawer } from './CanvasOperationalDrawer';
import { CanvasSettingsDialog } from './CanvasSettingsDialog';
import { useCanvasContextMenuPresenter } from './useCanvasContextMenuPresenter';
import type { CanvasShellProps } from './canvasShell.types';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { useCanvasOutputExpressionInspection } from './useCanvasOutputExpressionInspection';
import { useCanvasWorkbenchFocus } from './useCanvasWorkbenchFocus';
import { useCanvasModelSelection } from './useCanvasModelSelection';
import { useCanvasModelBrowser } from './useCanvasModelBrowser';
import { ProjectFlowRemoval } from './explorer/ProjectFlowRemoval';
import { CanvasInspectorDrafts } from './CanvasInspectorDrafts';
import { CanvasModelBrowserProvider } from './CanvasModelBrowser';
import { useCanvasCodeWorkbench } from './useCanvasCodeWorkbench';
import { CanvasCodeRouteEntry, type CanvasWorkbenchRouteTarget } from './CanvasCodeRouteEntry';
import { CanvasRunModelRouteEntry } from './CanvasRunModelRouteEntry';
import { useCanvasOperationDataTab } from './useCanvasOperationDataTab';
import { useCanvasShellSourceImport } from './useCanvasShellSourceImport';
import { useCanvasShellGraphPresentation } from './useCanvasShellGraphPresentation';
import { FlowOutputPickerContext, useFlowOutputReview } from './useFlowOutputReview';
import { useCanvasFirstModelDraft } from './firstModelDraft/useCanvasFirstModelDraft';
import { withCanvasFirstModelDraft } from './firstModelDraft/CanvasFirstModelDraft';
import {
  buildCanvasModelWorkbenchLayout,
  buildCanvasProjectFilesSurface,
} from './canvasShellWorkbenchSurfaces';
import styles from './CanvasShell.module.css';

function modelCatalogueState({
  panels,
  chromeState,
}: Pick<CanvasShellProps, 'panels' | 'chromeState'>) {
  if (panels.inspectorGraphNodes.length > 0) return 'ready';
  switch (chromeState.routeState) {
    case 'loading_graph':
    case 'loading_backend':
      return 'loading';
    case 'blocked_backend':
    case 'error_graph':
      return 'unavailable';
    default:
      return 'ready';
  }
}

function ModelEntryLoading({ language }: Readonly<{ language: string }>): JSX.Element {
  return (
    <CanvasShellMainPanelFrame defaultSize={100}>
      <div role="status" data-slot="model-entry-loading" className={styles.modelLoading}>
        {resolveCanvasExplorerCopy(language).projectModelsLoading}
      </div>
    </CanvasShellMainPanelFrame>
  );
}

export default function CanvasShell({
  layout,
  panels,
  graph,
  chromeState,
  graphCommands,
  chromeCommands,
  canvasCommands,
  workspaceCommands,
  canvasContextScreenToFlowPosition,
  sourceImportContinuation,
  onDbtProjectImported,
  warehouseSourceDataSampleQuery,
  canvasTransformDataSampleQuery,
  prepareModelPreview,
  runSnapshot,
}: CanvasShellProps): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasViewCopy(language);
  const semanticCopy = resolveCanvasSemanticEditorCopy(language);
  const projectRoot = workspaceCommands?.projectRoot;
  const focus = useCanvasWorkbenchFocus();
  const code = useCanvasCodeWorkbench(
    layout,
    panels.activeCanvasId,
    copy,
    focus,
    workspaceCommands,
    panels.inspectorAuthoring.workspaceScope
  );
  const model = useCanvasModelSelection({
    canvasId: panels.activeCanvasId,
    nodes: panels.inspectorGraphNodes,
    focus,
    workspaceScope: panels.inspectorAuthoring.workspaceScope,
    projectRoot,
    onActivate: code.showCanvas,
    onSelectCanvas: canvasCommands.onSelectCanvas,
    onAddCanvas: canvasCommands.onAddCanvas,
    closeCode:
      code.layout.contextualWorkbench?.id === 'project-code'
        ? code.layout.contextualWorkbench.requestClose
        : undefined,
  });
  const operationData = useCanvasOperationDataTab(semanticCopy);
  const firstModel = useCanvasFirstModelDraft({
    model,
    panels,
    routeState: chromeState.routeState,
    projectRoot,
    fileCatalogueEnabled: code.available,
    createNode: graphCommands.onCreateAuthoringNode,
  });
  const catalogue = modelCatalogueState({ panels, chromeState });
  const modelBrowser = useCanvasModelBrowser({
    canvasId: panels.activeCanvasId,
    workspaceScope: panels.inspectorAuthoring.workspaceScope,
    nodes: panels.inspectorGraphNodes,
    model,
    projectRoot,
    catalogueUnavailable: catalogue !== 'ready',
    inspectorTarget: panels.inspectorTarget,
    showCanvas: code.showCanvas,
    onInspect: graphCommands.onInspectNode,
    openFirstModelDraft: firstModel.openDraft,
  });
  const outputInspection = useCanvasOutputExpressionInspection(
    panels.activeCanvasId,
    panels.inspectorGraphNodes
  );
  const openModel = useCallback(
    (nodeId: string) => {
      if (!model.modelIds.has(nodeId)) return;
      model.open(nodeId);
    },
    [model.modelIds, model.open]
  );
  const graphPresentation = useCanvasShellGraphPresentation({
    graph,
    panels,
    runSnapshot,
    warehouseSourceDataSampleQuery,
    canvasTransformDataSampleQuery,
    prepareModelPreview,
    projectRoot,
    filePlacementLayoutKey: layout.filePlacementLayoutKey,
    showCardMetricsLabel: copy.showCardMetricsLabel,
    previewLabel: semanticCopy.previewAction,
    modelIds: model.modelIds,
    openModel,
    inspectOutput: outputInspection.open,
    showLineage: chromeState.columnLevelLineageEnabled || chromeState.impactOverlayEnabled,
  });

  const [canvasSettingsOpen, setCanvasSettingsOpen] = useState(false);
  const [dbtProjectImportOpen, setDbtProjectImportOpen] = useState(false);
  const openProjectCode = useCallback(
    async (path?: string): Promise<boolean> => {
      if (!(await code.openProjectCode(path))) return false;
      model.setActive(false);
      void outputInspection.workbench?.requestClose();
      return true;
    },
    [code.openProjectCode, model.setActive, outputInspection.workbench]
  );
  const onWorkbenchEntry = useCallback(
    (target: CanvasWorkbenchRouteTarget) => {
      if (target === 'code') return openProjectCode();
      modelBrowser.onBrowse(target);
    },
    [openProjectCode, modelBrowser.onBrowse]
  );
  const openDbtProjectImport = useCallback(() => setDbtProjectImportOpen(true), []);
  const openCanvasSettings = useCallback(() => setCanvasSettingsOpen(true), []);
  const restoreDbtImportFocus = useCallback(() => {
    const importAction = document.querySelector<HTMLElement>(
      '[data-slot="canvas-workspace-import-dbt-project-command"]'
    );
    const opener =
      importAction != null && importAction.closest('[inert], [hidden]') == null
        ? importAction
        : document.querySelector<HTMLElement>('[data-slot="shell-project-code-command"]');
    opener?.focus({ preventScroll: true });
  }, []);
  const sourceImport = useCanvasShellSourceImport({
    activeCanvasId: panels.activeCanvasId,
    scope: panels.inspectorAuthoring.workspaceScope,
    runtimeCapabilities: panels.runtimeCapabilities,
    canOpenSourceImport: layout.canOpenSourceImport,
    continuation: sourceImportContinuation,
    onComplete: graphCommands.onSourceImportComplete,
  });
  const contextMenuPresenter = useCanvasContextMenuPresenter({
    canEditEdges: panels.userPermissions.canEditEdges,
    canOpenSourceImport: sourceImport.available,
    canOpenCanvasSettings: true,
    authoringNodeKinds: panels.authoringNodeKinds,
    screenToFlowPosition: canvasContextScreenToFlowPosition ?? ((position) => position),
    onCreateAuthoringNode: graphCommands.onCreateAuthoringNode,
    onEdgesChange: graphCommands.onEdgesChange,
    onSetEdgeExecutionGate: graphCommands.onSetEdgeExecutionGate,
    onOpenSourceImport: sourceImport.openFromContext,
    onOpenCanvasSettings: openCanvasSettings,
  });
  const workbenchLayout = buildCanvasModelWorkbenchLayout({
    model,
    code,
    panels,
    nodes: graphPresentation.graph.nodesWithImpact,
    draftStatus: chromeState.draftStatusState,
    query: canvasTransformDataSampleQuery,
    preparePreview: prepareModelPreview,
    operationData,
    openSource: graphPresentation.openSource,
    outputInspection: outputInspection.workbench,
  });
  const projectFiles = buildCanvasProjectFilesSurface({
    code,
    projectRoot,
    openProjectCode,
    openDbtProjectImport: onDbtProjectImported == null ? undefined : openDbtProjectImport,
  });
  const firstModelVisible = modelBrowser.firstModelDraftVisible && !model.active && !code.active;
  const activeModelId = model.active && !code.active ? model.selected?.id : null;
  const inspected = layout.inspectorPanelVisible ? panels.inspectorNode : null;
  const flowOutput = useFlowOutputReview({
    canvasId: panels.activeCanvasId,
    readiness: chromeState.planRunReadiness,
    models: model.modelIds,
    activeModelId: activeModelId ?? inspected?.id,
    inspect: graphCommands.onInspectNode,
    showCanvas: () => {
      model.setActive(false);
      code.showCanvas();
    },
  });
  const activeLayout = withCanvasFirstModelDraft(
    workbenchLayout,
    firstModel,
    firstModelVisible,
    sourceImport.open
  );
  return (
    <CanvasInspectorDrafts scopeKey={modelBrowser.scopeKey}>
      <ProjectFlowRemoval
        scopeKey={modelBrowser.scopeKey}
        removal={
          activeLayout.centerSurfaceVisible || code.active
            ? undefined
            : canvasCommands.projectRemoval
        }
      >
        <CanvasModelBrowserProvider
          navigation={modelBrowser}
          modelCatalogue={modelBrowser.modelCatalogue}
          selectedId={model.selected?.id}
          active={model.active && !code.active}
          projectRoot={projectRoot}
          onManageConnections={sourceImport.manageConnections}
        >
          <ResizablePanelGroup
            data-slot="canvas-shell-panel-group"
            id="canvas-shell-horizontal-panels"
            direction="horizontal"
            className={styles.workspace}
          >
            <CanvasRunModelRouteEntry
              activeModelId={activeModelId}
              inspectedNodeId={inspected?.id}
              documents={panels.canvasDocuments}
              selectCanvas={canvasCommands.onSelectCanvas && model.selectCanvas}
              canSelectCanvas={
                panels.userPermissions.canEditEdges &&
                chromeState.draftStatusState.persistence !== 'blocked'
              }
              saving={canvasCommands.documentPending}
              documentMembers={canvasCommands.documentMembers}
              canvasId={panels.activeCanvasId}
              state={chromeState.routeState}
              nodes={panels.inspectorGraphNodes}
              modelIds={model.modelIds}
              openModel={openModel}
              inspect={graphCommands.onInspectNode}
            />
            {layout.surfaceStrategy?.operationalDrawer == null ? null : (
              <CanvasOperationalDrawer
                projectRoot={projectRoot}
                policy={layout.surfaceStrategy.operationalDrawer}
                panels={panels}
                chromeState={chromeState}
                runSnapshot={runSnapshot}
                onPreviewExecutionPlan={chromeCommands.onPreviewExecutionPlan}
                activeModelId={
                  activeModelId ?? (inspected?.role === 'transform' ? inspected.id : undefined)
                }
                onReviewPreviewOutput={
                  (layout.canSelectNodes ?? panels.userPermissions.canEditEdges)
                    ? flowOutput.review
                    : undefined
                }
                onStartRun={chromeCommands.onRun}
                selectionRecoveryCommands={chromeCommands.executionSelectionRecovery}
                dataSampleTabs={graphPresentation.dataSampleTabs}
                operationDataTab={model.selected == null ? undefined : operationData.tab}
              />
            )}
            <FlowOutputPickerContext.Provider value={flowOutput.picker}>
              <CanvasCodeRouteEntry
                ownerKey={code.ownerKey}
                modelOwnerKey={
                  catalogue === 'ready' ? (modelBrowser.scopeKey ?? panels.activeCanvasId) : null
                }
                modelLoading={
                  catalogue === 'loading' ? <ModelEntryLoading language={language} /> : null
                }
                onOpen={onWorkbenchEntry}
              >
                <CanvasShellMainPanel
                  projectFiles={projectFiles}
                  layout={activeLayout}
                  panels={graphPresentation.panels}
                  graph={graphPresentation.graph}
                  chromeState={chromeState}
                  graphCommands={graphCommands}
                  chromeCommands={chromeCommands}
                  onSelectCanvas={model.selectCanvas}
                  flowRevision={
                    activeLayout.centerSurfaceVisible || code.active
                      ? undefined
                      : canvasCommands.flowRevision
                  }
                  onAddCanvas={model.addCanvas}
                  onOpenSourceImport={sourceImport.open}
                  onOpenProjectCode={
                    code.available
                      ? () => {
                          void openProjectCode();
                        }
                      : undefined
                  }
                  onOpenCanvasSettings={openCanvasSettings}
                  onOpenModelEditor={openModel}
                  contextMenuPresenter={contextMenuPresenter}
                  workspaceTask={sourceImport.renderTask(
                    firstModelVisible
                      ? () => focus.enter('[data-slot="canvas-first-model-add-source"]')
                      : contextMenuPresenter.restoreContextMenuOpenerFocus
                  )}
                />
              </CanvasCodeRouteEntry>
            </FlowOutputPickerContext.Provider>
            <CanvasSettingsDialog
              open={canvasSettingsOpen}
              impactOverlayEnabled={chromeState.impactOverlayEnabled}
              columnLevelLineageEnabled={chromeState.columnLevelLineageEnabled}
              canUseCostOverlay={chromeState.canUseCostOverlay}
              costOverlayEnabled={chromeState.exclusiveOverlayMode === 'cost'}
              gridSize={graph.gridSize}
              canvasPalette={graph.canvasPalette}
              canvasGridVisible={graph.canvasGridVisible}
              canvasGridColor={graph.canvasGridColor}
              canvasSnapToGrid={graph.canvasSnapToGrid}
              canAutoLayout={panels.userPermissions.canEditEdges}
              onToggleImpact={chromeCommands.onToggleImpact}
              onToggleColumns={chromeCommands.onToggleColumns}
              onToggleCostOverlay={chromeCommands.onToggleCostOverlay}
              onGridSizeChange={chromeCommands.onGridSizeChange}
              onCanvasPaletteChange={chromeCommands.onCanvasPaletteChange}
              onToggleGridVisible={chromeCommands.onToggleGridVisible}
              onGridColorChange={chromeCommands.onGridColorChange}
              onToggleSnapToGrid={chromeCommands.onToggleSnapToGrid}
              onAutoLayout={chromeCommands.onAutoLayout}
              onRestoreFocus={contextMenuPresenter.restoreContextMenuOpenerFocus}
              onClose={() => setCanvasSettingsOpen(false)}
            />
            <DbtProjectImportDialog
              open={dbtProjectImportOpen}
              onClose={() => setDbtProjectImportOpen(false)}
              onRestoreFocus={restoreDbtImportFocus}
              onImported={(result, declarations) => {
                setDbtProjectImportOpen(false);
                onDbtProjectImported?.(result, declarations);
              }}
            />
          </ResizablePanelGroup>
        </CanvasModelBrowserProvider>
      </ProjectFlowRemoval>
    </CanvasInspectorDrafts>
  );
}
