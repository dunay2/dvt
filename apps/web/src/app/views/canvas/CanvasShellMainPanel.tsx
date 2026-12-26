/** Owned concern: compose Canvas chrome state, viewport, and center-surface overlay inside the main shell panel. */
import { effectivePublicationRequirements } from '@dvt/contracts';
import { useCanvasCodeInspection } from './useCanvasCodeInspection';
import { CanvasDocumentInspection } from './CanvasDocumentInspection';
import { ModelVersions } from './modelVersions/ModelVersions';
import { FlowVersions } from './flowVersions/FlowDocumentActions';
import type { FlowRevisionCommand } from './canvasFlowRevisionCommand';
import { CanvasGraphStatusOverlay } from './CanvasGraphStatusOverlay';
import { canvasExplorerCatalogueScopeKey } from './explorer/useCanvasExplorerCatalogPresentation';
import type { ReactNode } from 'react';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { getSqlWorksheetScopeKey } from '../sql/sqlWorksheet.types';
import type {
  CanvasExplorerActivityRail,
  CanvasExplorerProjectWorkspace,
} from './explorer/CanvasExplorer.types';
import {
  CanvasShellContextualWorkbenchSplit,
  CanvasShellMainPanelFrame,
  CanvasShellReadOnlyBannerSlot,
} from './CanvasShellMainPanelFrame';
import { CanvasNodeWorkbenchOverlay } from './CanvasNodeWorkbenchOverlay';
import {
  CanvasShellWorkspaceBody,
  projectCanvasShellSurfacePolicy,
  inspectionSuspended,
} from './CanvasShellWorkspaceComposition';
import { useCanvasModelRouteEntryPending } from './CanvasCodeRouteEntry';
import { useCanvasNativeNodeEntry } from './useCanvasNativeNodeEntry';
import CanvasViewport from './CanvasViewport';
import { resolveFlowFrameTarget } from './canvasFlowFrameTarget';
import { CanvasWorkspaceMenuContributionRegistrar } from './CanvasWorkspaceMenuContributionRegistrar';
import type { CanvasWorkspaceMenuContribution } from './canvasWorkspaceMenuContributionStore';
import type { PlanRunReadinessReadModel } from './canvasPlanReadiness';
import type { CanvasContextMenuPresenter } from './useCanvasContextMenuPresenter';
import type {
  CanvasShellChromeCommands,
  CanvasShellChromeState,
  CanvasShellGraph,
  CanvasShellGraphCommands,
  CanvasShellLayout,
  CanvasShellOpenDataRegistryCommand,
  CanvasShellPanels,
} from './canvasShell.types';

type CanvasShellMainPanelProps = Readonly<{
  layout: CanvasShellLayout;
  panels: CanvasShellPanels;
  graph: CanvasShellGraph;
  chromeState: CanvasShellChromeState;
  graphCommands: CanvasShellGraphCommands;
  chromeCommands: CanvasShellChromeCommands;
  onOpenSourceImport?: CanvasShellOpenDataRegistryCommand;
  onOpenProjectCode?: () => void;
  onAddCanvas?: CanvasWorkspaceMenuContribution['onAddCanvas'];
  onSelectCanvas?: CanvasWorkspaceMenuContribution['onSelectCanvas'];
  flowRevision?: FlowRevisionCommand | undefined;
  onOpenCanvasSettings?: () => void;
  onOpenModelEditor?: (nodeId: string) => void;
  contextMenuPresenter: CanvasContextMenuPresenter;
  workspaceTask?: ReactNode;
  projectFiles?: CanvasExplorerProjectWorkspace &
    Readonly<{
      tree: ReactNode;
      panel?: ReactNode;
      active: boolean;
      onClose?: () => Promise<boolean>;
    }>;
}>;

function CanvasShellMenuContributionRegistrars({
  panels,
  chromeState,
  chromeCommands,
  onOpenProjectCode,
  onSelectCanvas,
  onAddCanvas,
  projectFiles,
  workspaceTask,
}: Pick<
  CanvasShellMainPanelProps,
  | 'panels'
  | 'chromeState'
  | 'chromeCommands'
  | 'onOpenProjectCode'
  | 'onSelectCanvas'
  | 'onAddCanvas'
  | 'projectFiles'
  | 'workspaceTask'
>): JSX.Element {
  // The Code owner handles admission, flush failures and current-intent checks.
  return (
    <CanvasWorkspaceMenuContributionRegistrar
      activeCanvas={panels.activeCanvas}
      documentScope={JSON.stringify(panels.inspectorAuthoring.workspaceScope)}
      canvasDocuments={panels.canvasDocuments}
      onSelectCanvas={onSelectCanvas}
      onAddCanvas={onAddCanvas}
      canExportProjectSnapshot={chromeState.canExportProjectSnapshot}
      canImportProjectSnapshot={chromeState.canImportProjectSnapshot}
      canOpenProjectCode={typeof onOpenProjectCode === 'function'}
      onExportProjectSnapshot={chromeCommands.onExportProjectSnapshot}
      onImportProjectSnapshotFile={chromeCommands.onImportProjectSnapshotFile}
      onOpenProjectCode={onOpenProjectCode}
      codeTab={
        projectFiles?.panel == null
          ? undefined
          : {
              active: workspaceTask == null && projectFiles.active,
              onSelect: () => {
                void projectFiles.onActivate();
              },
              onCanvas: projectFiles.onCanvas,
              onClose:
                projectFiles.onClose == null
                  ? undefined
                  : () => {
                      void projectFiles.onClose?.();
                    },
            }
      }
    />
  );
}

function resolveSqlReferenceScope(
  panels: CanvasShellPanels,
  canExecuteSql?: boolean
): string | undefined {
  const scope = panels.inspectorAuthoring.workspaceScope;
  return scope != null && canExecuteSql ? getSqlWorksheetScopeKey(scope) : undefined;
}

function CanvasShellViewport({
  layout,
  panels,
  graph,
  graphCommands,
  onOpenSourceImport,
  onOpenCanvasSettings,
  contextMenuPresenter,
  workspaceTask,
  projectFiles,
  wrapInspector,
  activityRail,
  externalNodeSurfaceActive,
  previewReadiness,
}: Pick<
  CanvasShellMainPanelProps,
  | 'layout'
  | 'panels'
  | 'graph'
  | 'graphCommands'
  | 'onOpenSourceImport'
  | 'onOpenCanvasSettings'
  | 'contextMenuPresenter'
  | 'workspaceTask'
  | 'projectFiles'
> & {
  wrapInspector?: (surface: ReactNode) => ReactNode;
  activityRail: CanvasExplorerActivityRail;
  externalNodeSurfaceActive: boolean;
  previewReadiness?: PlanRunReadinessReadModel;
}): JSX.Element {
  const scope = panels.inspectorAuthoring.workspaceScope;
  const canExecuteSql = useAuthorizationStore((state) => state.userPermissions.canExecuteSql);
  const catalogueScopeKey = canvasExplorerCatalogueScopeKey(scope, projectFiles?.projectRoot);
  return (
    <CanvasViewport
      workspaceTask={workspaceTask}
      projectFiles={projectFiles}
      activityRail={activityRail}
      wrapInspector={wrapInspector}
      canEditEdges={panels.userPermissions.canEditEdges}
      canMoveNodes={layout.canMoveNodes}
      referencePlacementScope={layout.referencePlacementScope}
      canSelectNodes={layout.canSelectNodes}
      nodesWithImpact={graph.nodesWithImpact}
      sourceCatalogue={panels.inspectorGraphNodes}
      sourceCatalogueCanvasId={panels.activeCanvasId ?? undefined}
      onInspectNode={graphCommands.onInspectNode}
      previewReadiness={panels.userPermissions.canPlan ? previewReadiness : undefined}
      inspectorTarget={panels.inspectorTarget}
      frameTarget={resolveFlowFrameTarget(layout, panels, externalNodeSurfaceActive)}
      catalogueScopeKey={catalogueScopeKey}
      sqlReferenceScopeKey={resolveSqlReferenceScope(panels, canExecuteSql)}
      edges={graph.edges}
      nodeTypes={graph.nodeTypes}
      gridSize={graph.gridSize}
      canvasPalette={graph.canvasPalette}
      canvasGridVisible={graph.canvasGridVisible}
      canvasGridColor={graph.canvasGridColor}
      canvasSnapToGrid={graph.canvasSnapToGrid}
      viewport={graph.viewport}
      frozenNodeIds={graph.frozenNodeIds}
      onToggleFrozenNode={graphCommands.onToggleFrozenNode}
      publicationRequirements={effectivePublicationRequirements(panels.activeCanvas ?? undefined)}
      onNodesChange={graphCommands.onNodesChange}
      onNodeDragStop={graphCommands.onNodeDragStop}
      onEdgesChange={graphCommands.onEdgesChange}
      onConnect={graphCommands.onConnect}
      onReconnect={graphCommands.onReconnect}
      onViewportChange={graphCommands.onViewportChange}
      onDrop={graphCommands.onDrop}
      onDragOver={graphCommands.onDragOver}
      authoringNodeKinds={panels.authoringNodeKinds}
      onCreateAuthoringNode={graphCommands.onCreateAuthoringNode}
      importedNodeFocusIds={panels.importedNodeFocusIds}
      onImportedNodeFocusComplete={graphCommands.onImportedNodeFocusComplete}
      onImpactFocusNodeChange={graphCommands.onImpactFocusNodeChange}
      canOpenSourceImport={typeof onOpenSourceImport === 'function'}
      onOpenSourceImport={
        onOpenSourceImport == null
          ? undefined
          : (flowPosition) =>
              onOpenSourceImport({
                intent: 'import-sources',
                ...(flowPosition == null ? {} : { placement: { canvasPosition: flowPosition } }),
              })
      }
      onManageConnections={
        onOpenSourceImport == null
          ? undefined
          : () => onOpenSourceImport({ intent: 'manage-connections' })
      }
      canOpenCanvasSettings={typeof onOpenCanvasSettings === 'function'}
      onOpenCanvasSettings={onOpenCanvasSettings}
      contextMenuPresenter={contextMenuPresenter}
      externalNodeSurfaceActive={externalNodeSurfaceActive}
    />
  );
}

function CanvasShellMainSurface({
  layout,
  panels,
  graph,
  graphCommands,
  onOpenSourceImport,
  onOpenCanvasSettings,
  contextMenuPresenter,
  wrapInspector,
  workspaceTask,
  projectFiles,
  modelEntryPending,
  previewReadiness,
}: Pick<
  CanvasShellMainPanelProps,
  | 'layout'
  | 'panels'
  | 'graph'
  | 'graphCommands'
  | 'onOpenSourceImport'
  | 'onOpenCanvasSettings'
  | 'contextMenuPresenter'
  | 'workspaceTask'
  | 'projectFiles'
> & {
  wrapInspector: (surface: ReactNode, hidden: boolean) => ReactNode;
  modelEntryPending: boolean;
  previewReadiness?: PlanRunReadinessReadModel;
}): JSX.Element {
  const input = { layout, panels, projectFiles, workspaceTask, modelEntryPending };
  const owner = JSON.stringify([
    panels.inspectorAuthoring.workspaceScope,
    panels.activeCanvasId,
    projectFiles?.projectRoot,
  ]);
  const inspection = useCanvasCodeInspection(owner, projectFiles, inspectionSuspended(input));
  const codeVisible = workspaceTask == null && projectFiles?.active === true;
  const { inspectorInViewport, contextualWorkbench, externalNodeSurfaceActive, hideNodeInspector } =
    projectCanvasShellSurfacePolicy({ ...input, inspectionActive: inspection.active });
  // Suspend transient node surfaces and global Delete while another surface is active.
  const viewport = (
    <CanvasShellViewport
      workspaceTask={workspaceTask}
      projectFiles={projectFiles}
      activityRail={{ codeVisible }}
      externalNodeSurfaceActive={externalNodeSurfaceActive}
      previewReadiness={previewReadiness}
      wrapInspector={(surface) =>
        wrapInspector(
          <CanvasDocumentInspection view={inspection.view}>{surface}</CanvasDocumentInspection>,
          hideNodeInspector || !inspectorInViewport
        )
      }
      layout={layout}
      panels={panels}
      graph={graph}
      graphCommands={graphCommands}
      onOpenSourceImport={onOpenSourceImport}
      onOpenCanvasSettings={onOpenCanvasSettings}
      contextMenuPresenter={contextMenuPresenter}
    />
  );

  const baseSurface = (
    <CanvasShellWorkspaceBody
      navigation={inspection.port}
      layout={layout}
      panels={panels}
      projectFiles={projectFiles}
      workspaceTask={workspaceTask}
      viewport={viewport}
      codeVisible={codeVisible}
      modelEntryPending={modelEntryPending}
    />
  );

  return (
    <CanvasShellContextualWorkbenchSplit
      baseSurface={baseSurface}
      workbench={workspaceTask == null ? contextualWorkbench : undefined}
      wrapInspector={(surface) => wrapInspector(surface, hideNodeInspector || inspectorInViewport)}
    />
  );
}

export function CanvasShellMainPanel({
  layout,
  panels,
  graph,
  chromeState,
  graphCommands,
  chromeCommands,
  onOpenSourceImport,
  onOpenProjectCode,
  onSelectCanvas,
  onAddCanvas,
  flowRevision,
  onOpenCanvasSettings,
  onOpenModelEditor,
  contextMenuPresenter,
  workspaceTask,
  projectFiles,
}: CanvasShellMainPanelProps): JSX.Element {
  const modelEntryPending = useCanvasModelRouteEntryPending();
  const shouldShowGraphStatusOverlay =
    !modelEntryPending &&
    workspaceTask == null &&
    projectFiles?.active !== true &&
    (layout.centerSurface == null || layout.centerSurfaceVisible === false);

  const nodeEntryCapture = useCanvasNativeNodeEntry(panels.activeCanvasId, onOpenModelEditor);
  return (
    <CanvasShellMainPanelFrame defaultSize={100} nodeEntryCapture={nodeEntryCapture}>
      <CanvasShellMenuContributionRegistrars
        panels={panels}
        chromeState={chromeState}
        chromeCommands={chromeCommands}
        onOpenProjectCode={onOpenProjectCode}
        onSelectCanvas={onSelectCanvas}
        onAddCanvas={onAddCanvas}
        projectFiles={projectFiles}
        workspaceTask={workspaceTask}
      />
      {layout.readOnlyBanner ? (
        <CanvasShellReadOnlyBannerSlot>{layout.readOnlyBanner}</CanvasShellReadOnlyBannerSlot>
      ) : null}
      <ModelVersions state={chromeState} commands={chromeCommands} canvasId={panels.activeCanvasId}>
        <FlowVersions
          command={flowRevision}
          scopeKey={JSON.stringify(panels.inspectorAuthoring.workspaceScope)}
          owner={{ panels, graph, chromeState, graphCommands, chromeCommands }}
        >
          <CanvasShellMainSurface
            modelEntryPending={modelEntryPending}
            previewReadiness={chromeState.planRunReadiness}
            workspaceTask={workspaceTask}
            projectFiles={projectFiles}
            layout={layout}
            panels={panels}
            graph={graph}
            graphCommands={graphCommands}
            onOpenSourceImport={onOpenSourceImport}
            onOpenCanvasSettings={onOpenCanvasSettings}
            contextMenuPresenter={contextMenuPresenter}
            wrapInspector={(surface, hidden) => (
              <CanvasNodeWorkbenchOverlay
                layout={layout}
                panels={panels}
                currentProjectRoot={projectFiles?.projectRoot}
                onHide={chromeCommands.onHideInspector}
                onOpenModelEditor={onOpenModelEditor}
                hidden={hidden}
              >
                {surface}
              </CanvasNodeWorkbenchOverlay>
            )}
          />
        </FlowVersions>
      </ModelVersions>
      {shouldShowGraphStatusOverlay ? (
        <CanvasGraphStatusOverlay
          activeCanvas={panels.activeCanvas}
          draftStatusState={chromeState.draftStatusState}
          onReloadLatestDraft={chromeCommands.onReloadLatestDraft}
        />
      ) : null}
    </CanvasShellMainPanelFrame>
  );
}
