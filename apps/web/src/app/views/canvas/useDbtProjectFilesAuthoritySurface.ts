/** Owned concern: adapt external dbt project-file authority into the shared Canvas surface contracts. */
import { useWorkbenchScope } from '../../components/shell/useWorkbenchScope';
import {
  resolveDbtSourceImportContinuation,
  useCanvasDbtSourceImportContinuationStore,
} from './canvasDbtSourceImportContinuationStore';
import { usePublishedRouteBootstrap } from '../../bootstrap/usePublishedRouteBootstrap';
import { dbtCanvasSurfaceStrategy } from '../../plugins/dbt/dbtCanvasSurfaceStrategy';
import { DVT_AUTHORING_NODE_KINDS } from '../../plugins/dvt/dvtNodeTypeCatalog';
import type { DbtProjectFilesAuthorityBinding } from '../../ports/dbtProjectGraph';
import { useSessionContext } from '../../services/AppServicesContext';
import {
  useApplicationLanguageStore,
  type ApplicationLanguage,
} from '../../stores/applicationLanguageStore';
import type { CanvasModalHostProps } from './canvasModalHost.types';
import { CANVAS_ROUTE_ID } from './canvasDraftPresentationStore';
import type { CanvasShellProps } from './canvasShell.types';
import { buildCanvasPlanPreview } from './canvasModalHostPropsBuilder';
import { renderDbtProjectFileStatus } from './DbtProjectFileStatus';
import {
  presentDbtExecutionConnectionReadiness,
  resolveDbtProjectFileState,
} from './dbtProjectFileSurfaceState';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { buildDbtExecutionTargetWorkbenchContributions } from './dbtExecutionTargetWorkbenchContribution';
import { buildDbtProjectFileCodeWorkbench } from './dbtProjectFileCodeWorkbench';
import { buildDbtWorkspaceFileCodeContributions } from './dbtWorkspaceFileCodeContribution';
import { buildDbtYamlDescriptionWorkbenchContributions } from './dbtYamlDescriptionWorkbenchContribution';
import {
  resolveDbtProjectFileSourceImportFocus,
  useDbtProjectFilesAuthorityController,
} from './useDbtProjectFilesAuthorityController';

const FILE_AUTHORITY_SOURCE_IMPORT_KINDS = DVT_AUTHORING_NODE_KINDS.filter(
  (registration) => registration.kind === 'dvt:source'
);

type DbtProjectFilesAuthorityController = ReturnType<typeof useDbtProjectFilesAuthorityController>;

type DbtProjectFilesAuthoritySurface = Readonly<{
  shellProps: CanvasShellProps;
  modalHostProps: CanvasModalHostProps;
}>;

function unsupportedFileProjectionCommand(commandName: string): never {
  throw new Error(`${commandName} is unavailable while dbt project files are semantic authority.`);
}

function resolveProjectTitle(projectRoot: string): string {
  const pathSegments = projectRoot.split(/[\\/]/).filter((segment) => segment.length > 0);
  return pathSegments.at(-1) ?? projectRoot;
}

function buildFileWorkbenches(
  controller: DbtProjectFilesAuthorityController,
  applicationLanguage: ApplicationLanguage,
  copy: ReturnType<typeof resolveCanvasViewCopy>
) {
  const projectRoot = controller.authorityBinding.authority.projectRoot;
  const dbtProject = controller.query.isSuccess ? controller.query.data : undefined;
  const inspectorWorkbenchContributions = [
    ...buildDbtExecutionTargetWorkbenchContributions({
      node: controller.inspectorNode,
      target: controller.query.data?.executionTarget,
      language: applicationLanguage,
    }),
    ...buildDbtYamlDescriptionWorkbenchContributions({
      canvasId: controller.authorityBinding.canvasId,
      node: controller.inspectorNode,
      onProjectChanged: controller.refreshProjectGraphAfterMutation,
      onReloadLatest: controller.reloadNodeDescription,
    }),
    ...buildDbtWorkspaceFileCodeContributions({
      node: controller.inspectorNode,
      projectRoot,
      editorRef: controller.nodeCodeEditorRef,
      reconcilePersistedFile: controller.reconcileCodeFilePersistence,
      dbtProject,
    }),
  ];
  const contextualWorkbench = buildDbtProjectFileCodeWorkbench({
    copy,
    workbenchRef: controller.projectCodeEditorRef,
    onClose: controller.closeCodeWorkbench,
    reconcilePersistedFile: controller.reconcileCodeFilePersistence,
    projectRoot,
    fileSelectionRequest: controller.projectCodeFileSelectionRequest,
    open: controller.projectCodeWorkbenchOpen,
    dbtProject,
  });

  return { inspectorWorkbenchContributions, contextualWorkbench };
}

function useSourceImportContinuation(
  binding: DbtProjectFilesAuthorityBinding
): CanvasShellProps['sourceImportContinuation'] {
  const { instanceKey } = useWorkbenchScope();
  const session = useCanvasDbtSourceImportContinuationStore();
  const current = resolveDbtSourceImportContinuation(session.pending, instanceKey, binding);
  if (current == null) return;
  const { initialSelection, autoOpen } = current;
  return {
    initialSelection,
    autoOpen,
    onDismiss: () => session.dismiss(initialSelection),
    onComplete: (result) => {
      if (resolveDbtProjectFileSourceImportFocus(binding, result) != null)
        session.consume(initialSelection);
    },
  };
}

export function useDbtProjectFilesAuthoritySurface({
  authorityBinding,
  onDbtProjectImported,
  screenToFlowPosition,
}: Readonly<{
  authorityBinding: DbtProjectFilesAuthorityBinding;
  onDbtProjectImported: NonNullable<CanvasShellProps['onDbtProjectImported']>;
  screenToFlowPosition: NonNullable<CanvasShellProps['canvasContextScreenToFlowPosition']>;
}>): DbtProjectFilesAuthoritySurface {
  const controller = useDbtProjectFilesAuthorityController(authorityBinding);
  const sourceImportContinuation = useSourceImportContinuation(authorityBinding);
  const sessionContext = useSessionContext();
  const applicationLanguage = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasViewCopy(applicationLanguage);
  const state = resolveDbtProjectFileState(
    controller.graphRead,
    controller.canonicalNodes.length > 0,
    copy
  );
  usePublishedRouteBootstrap(CANVAS_ROUTE_ID, state.bootstrap);
  const { inspectorWorkbenchContributions, contextualWorkbench } = buildFileWorkbenches(
    controller,
    applicationLanguage,
    copy
  );
  const projectRoot = controller.authorityBinding.authority.projectRoot;
  const activeCanvas = {
    id: controller.authorityBinding.canvasId,
    kind: 'transformation',
    title: resolveProjectTitle(projectRoot),
    defaultPermission: 'read' as const,
  };
  const shellProps: CanvasShellProps = {
    layout: {
      focusMode: controller.presentation.focusMode,
      inspectorPanelVisible: controller.presentation.inspectorPanelVisible,
      canOpenSourceImport: true,
      canMoveNodes: true,
      referencePlacementScope: controller.referencePlacementScope,
      filePlacementLayoutKey: controller.layoutKey,
      canSelectNodes: true,
      surfaceStrategy: dbtCanvasSurfaceStrategy,
      contextualWorkbench,
      ...renderDbtProjectFileStatus(
        state,
        controller.execution.commandBar ? { bar: controller.execution.commandBar, copy } : undefined
      ),
    },
    panels: {
      authoringNodeKinds: FILE_AUTHORITY_SOURCE_IMPORT_KINDS,
      activeCanvasId: activeCanvas.id,
      activeCanvas,
      canvasDocuments: [activeCanvas],
      executionEnvironmentOptions: [],
      inspectorNode: controller.inspectorNode,
      inspectorTarget: controller.presentation.inspectorTarget,
      inspectorPreferredTabId: controller.presentation.inspectorPreferredTabId,
      inspectorPreferredTabRequestId: controller.presentation.inspectorPreferredTabRequestId,
      inspectorGraphNodes: controller.canonicalNodes,
      inspectorGraphEdges: controller.canonicalEdges,
      inspectorAuthoring: {
        workspaceScope: sessionContext.getWorkspaceScopeSnapshot(),
        canEditNode: false,
        onApplyNodeDraft: () => unsupportedFileProjectionCommand('Edit graph node properties'),
      },
      inspectorWorkbenchContributions,
      activeRunId: controller.activeRunId,
      registeredPlugins: controller.registeredPlugins,
      userPermissions: {
        canPlan: controller.execution.canPlan,
        canRun: controller.execution.canRun,
        canEditEdges: false,
      },
      importedNodeFocusIds: controller.importedNodeFocusIds,
      runtimeCapabilities: controller.runtimeCapabilities,
    },
    graph: {
      nodesWithImpact: controller.nodesWithCommands,
      edges: controller.edges,
      nodeTypes: controller.nodeTypes,
      gridSize: controller.presentation.gridSize,
      canvasPalette: controller.presentation.canvasPalette,
      canvasGridVisible: controller.presentation.canvasGridVisible,
      canvasGridColor: controller.presentation.canvasGridColor,
      canvasSnapToGrid: controller.presentation.canvasSnapToGrid,
      viewport: controller.persistedViewport,
      frozenNodeIds: controller.frozenNodeIds,
    },
    chromeState: {
      routeState: state.routeState,
      draftStatusState: {
        label: copy.dbtFileProject,
        tone: 'neutral',
        showReloadAction: false,
        persistence: 'durable',
      },
      canPlanGraph: controller.execution.canPlanGraph,
      canStartRun: controller.execution.canStartRun,
      canExportProjectSnapshot: false,
      canImportProjectSnapshot: false,
      planRunReadiness: presentDbtExecutionConnectionReadiness(
        controller.execution.planRunReadiness,
        controller.query.data,
        copy
      ),
      executionSelectionRecovery: controller.executionSelectionRecovery,
      exclusiveOverlayMode: 'runtime',
      canUseCostOverlay: false,
      impactOverlayEnabled: controller.presentation.impactOverlayEnabled,
      columnLevelLineageEnabled: controller.presentation.columnLevelLineageEnabled,
    },
    graphCommands: controller.graphCommands,
    chromeCommands: controller.chromeCommands,
    canvasCommands: controller.canvasCommands,
    workspaceCommands: {
      projectRoot,
      onOpenProjectCode: controller.openProjectCode,
    },
    canvasContextScreenToFlowPosition: screenToFlowPosition,
    sourceImportContinuation,
    onDbtProjectImported,
  };

  const modalHostProps: CanvasModalHostProps = {
    planPreview: buildCanvasPlanPreview(controller.execution, controller.currentPlan),
  };

  return { shellProps, modalHostProps };
}
