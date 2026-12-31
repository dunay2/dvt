/**
 * Owned concern: define the semantic component contract for CanvasShell.
 */
import type { Edge, Node, NodeTypes, ReactFlowProps } from '@xyflow/react';
import type React from 'react';
import type { DbtProjectImportResult, DbtProjectSourceTableDeclaration } from '@dvt/contracts';

import type {
  ImportSourcesResult,
  IWarehouseSourceDataSampleQueryPort,
} from '../../ports/workspace';
import type { ICanvasTransformDataSampleQueryPort } from '../../ports/canvasDataSample';
import type {
  SourceImportInitialSelection,
  SourceImportWizardEntry,
} from '../../components/sourceImportWizard/types';
import type { NodeKindRegistration } from '../../plugins/nodeTypeContracts';
import type { CanvasSurfaceStrategy } from '../../plugins/canvasSurfaceStrategyContracts';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type { CanvasHexColor } from './canvasPalette';
import type { CanvasRouteState } from './canvasDraftPresentationModel';
import type { CanvasDraftStatusState } from './canvasDraftStatusState';
import type { CanvasInspectorAuthoringContract } from './canvasInspectorAuthoring.types';
import type { CanvasRelationalTreeAuthoringContract } from './canvasRelationalTreeWorkbench.types';
import type { CanvasNodeWorkbenchContribution } from './canvasNodeWorkbenchContribution';
import type { ProjectCanvasDocument, SelectProjectCanvas } from './canvasProjectCanvasLifecycle';
import type { WorkspaceOption } from '../../services/config/workspaceConfig';
import type { RuntimeCapabilities } from '../../plugins/registry';
import type { PlanRunReadinessReadModel } from './canvasPlanReadiness';
import type { CreateCanvasAuthoringNode } from './canvasGraphHandlerContracts';
import type {
  CanvasInspectorCommand,
  CanvasInspectorTarget,
} from '../../stores/canvasInspectorTarget';
import type { CanvasSourceImportCompletionContext } from './canvasMutationHandlerContracts';
import type { CanvasContextMenuPosition } from './canvasInteractionCommandSurface';
import type {
  CanvasExecutionSelectionRecoveryCommands,
  CanvasExecutionSelectionRecoveryReadModel,
} from '../../types/canvasExecutionSelectionRecovery';
import type { RunSnapshot } from '../../ports/runs';
import type { CanvasEdgeCommandRunner } from './useCanvasEdgeCommandRunner';
import type { ProjectRemoval } from './canvasProjectRemoval';
import type { FlowRevisionCommand } from './canvasFlowRevisionCommand';
import type { CanvasModelPreviewPreparation } from './canvasDraftLifecycle.types';

export type UserPermissions = {
  canPlan: boolean;
  canRun: boolean;
  canEditEdges: boolean;
};

type CanvasViewport = {
  x: number;
  y: number;
  zoom: number;
};

export type CanvasShellLayout = {
  focusMode: boolean;
  inspectorPanelVisible: boolean;
  canOpenSourceImport: boolean;
  canMoveNodes?: boolean;
  referencePlacementScope?: string;
  filePlacementLayoutKey?: string;
  canSelectNodes?: boolean;
  surfaceStrategy: CanvasSurfaceStrategy | null;
  contextualWorkbench?: CanvasShellContextualWorkbench;
  centerSurface?: React.ReactNode;
  centerSurfaceVisible?: boolean;
  modelWorkspace?: Readonly<{ currentId: string | null; openIds: readonly string[] }>;
  readOnlyBanner?: React.ReactNode;
};

export type CanvasShellContextualWorkbench = Readonly<{
  id: 'project-code' | 'output-expression';
  presentation?: 'docked';
  title: string;
  closeLabel: string;
  moveLabel?: string;
  description?: string;
  panel: React.ReactNode;
  /** Check the caller's navigation intent after flushing and before closing the editor. */
  requestClose: (isCurrent?: () => boolean) => Promise<boolean>;
}>;

export type CanvasShellPanels = {
  authoringNodeKinds: readonly NodeKindRegistration[];
  activeCanvasId: string | null;
  activeCanvas: ProjectCanvasDocument | null;
  canvasDocuments: readonly ProjectCanvasDocument[];
  executionEnvironmentOptions: readonly WorkspaceOption[];
  inspectorNode: CanonicalNode | null;
  inspectorTarget?: CanvasInspectorTarget | null;
  inspectorPreferredTabId: string | null;
  inspectorPreferredTabRequestId: number;
  inspectorGraphNodes: readonly CanonicalNode[];
  inspectorGraphEdges: readonly CanonicalEdge[];
  inspectorAuthoring: CanvasInspectorAuthoringContract;
  relationalTreeAuthoring?: CanvasRelationalTreeAuthoringContract;
  inspectorWorkbenchContributions: readonly CanvasNodeWorkbenchContribution[];
  activeRunId: string | null;
  registeredPlugins: ReadonlySet<string>;
  runtimeCapabilities?: RuntimeCapabilities;
  userPermissions: UserPermissions;
  importedNodeFocusIds: string[];
};

export type CanvasShellGraph = {
  nodesWithImpact: Node[];
  edges: Edge[];
  nodeTypes: NodeTypes;
  gridSize: number;
  canvasPalette: CanvasHexColor;
  canvasGridVisible: boolean;
  canvasGridColor: CanvasHexColor;
  canvasSnapToGrid: boolean;
  viewport: CanvasViewport | null;
  frozenNodeIds: ReadonlySet<string>;
};

export type CanvasShellChromeState = {
  routeState: CanvasRouteState;
  draftStatusState: CanvasDraftStatusState;
  canPlanGraph: boolean;
  canStartRun: boolean;
  canExportProjectSnapshot: boolean;
  canImportProjectSnapshot: boolean;
  planRunReadiness: PlanRunReadinessReadModel;
  executionSelectionRecovery: CanvasExecutionSelectionRecoveryReadModel | null;
  exclusiveOverlayMode: 'runtime' | 'cost';
  canUseCostOverlay: boolean;
  impactOverlayEnabled: boolean;
  columnLevelLineageEnabled: boolean;
};

export type CanvasShellGraphCommands = {
  onNodesChange: NonNullable<ReactFlowProps<Node, Edge>['onNodesChange']>;
  onNodeDragStop: NonNullable<ReactFlowProps<Node, Edge>['onNodeDragStop']>;
  onEdgesChange: NonNullable<ReactFlowProps<Node, Edge>['onEdgesChange']>;
  onConnect?: NonNullable<ReactFlowProps<Node, Edge>['onConnect']>;
  onReconnect?: NonNullable<ReactFlowProps<Node, Edge>['onReconnect']>;
  onSetEdgeExecutionGate?: CanvasEdgeCommandRunner['setExecutionGate'];
  onViewportChange: (viewport: CanvasViewport) => void;
  onDrop: React.DragEventHandler<HTMLDivElement>;
  onInspectNode: CanvasInspectorCommand;
  onDragOver: React.DragEventHandler<HTMLDivElement>;
  onToggleFrozenNode: (nodeId: string) => void;
  onCreateAuthoringNode?: CreateCanvasAuthoringNode;
  onSourceImportComplete: (
    result: ImportSourcesResult,
    context?: CanvasSourceImportCompletionContext
  ) => void;
  onImportedNodeFocusComplete: () => void;
  onImpactFocusNodeChange?: (nodeId: string | null) => void;
};

export type CanvasShellChromeCommands = {
  onHideInspector: () => void | boolean | Promise<void | boolean>;
  onShowInspector: () => void;
  onAutoLayout?: () => void;
  onToggleCostOverlay?: () => void;
  onToggleImpact: () => void;
  onToggleColumns: () => void;
  onGridSizeChange: (size: number) => void;
  onCanvasPaletteChange: (color: CanvasHexColor) => void;
  onToggleGridVisible: () => void;
  onGridColorChange: (color: CanvasHexColor) => void;
  onToggleSnapToGrid: () => void;
  onExportProjectSnapshot?: () => void;
  onImportProjectSnapshotFile?: (file: File) => void;
  onReloadLatestDraft: () => void;
  onPreviewExecutionPlan: () => void;
  onRun: () => void;
  executionSelectionRecovery: CanvasExecutionSelectionRecoveryCommands | null;
};

export type CanvasShellCanvasCommands = {
  projectRemoval?: ProjectRemoval | undefined;
  flowRevision?: FlowRevisionCommand | undefined;
  onAddCanvas?: (title: string) => Promise<void>;
  onSelectCanvas?: SelectProjectCanvas;
  documentPending?: boolean;
  documentMembers?: readonly string[] | undefined;
};

export type CanvasShellWorkspaceCommands = Readonly<{
  projectRoot?: string;
  onOpenProjectCode?: (path?: string) => Promise<boolean>;
}>;

export type CanvasShellProps = Readonly<{
  layout: CanvasShellLayout;
  panels: CanvasShellPanels;
  graph: CanvasShellGraph;
  chromeState: CanvasShellChromeState;
  graphCommands: CanvasShellGraphCommands;
  chromeCommands: CanvasShellChromeCommands;
  canvasCommands: CanvasShellCanvasCommands;
  workspaceCommands?: CanvasShellWorkspaceCommands;
  warehouseSourceDataSampleQuery?: IWarehouseSourceDataSampleQueryPort;
  canvasTransformDataSampleQuery?: ICanvasTransformDataSampleQueryPort;
  prepareModelPreview?: CanvasModelPreviewPreparation;
  runSnapshot?: RunSnapshot | null;
  canvasContextScreenToFlowPosition?: (
    screenPosition: CanvasContextMenuPosition
  ) => CanvasContextMenuPosition;
  sourceImportContinuation?: Readonly<{
    initialSelection: SourceImportInitialSelection;
    autoOpen: boolean;
    onDismiss: () => void;
    onComplete: (result: ImportSourcesResult) => void;
  }>;
  onDbtProjectImported?: (
    result: DbtProjectImportResult,
    sourceTableDeclarations: readonly DbtProjectSourceTableDeclaration[]
  ) => void;
}>;

export type CanvasShellDataRegistryRequest =
  | Extract<SourceImportWizardEntry, { intent: 'manage-connections' }>
  | (Extract<SourceImportWizardEntry, { intent: 'import-sources' }> &
      Readonly<{
        placement?: CanvasShellSourceImportPlacement;
        onGraphSourcesImported?: (sourceIds: readonly string[]) => void;
      }>);

export type CanvasShellOpenDataRegistryCommand = (request?: CanvasShellDataRegistryRequest) => void;

export type CanvasShellSourceImportPlacement = CanvasSourceImportCompletionContext;
