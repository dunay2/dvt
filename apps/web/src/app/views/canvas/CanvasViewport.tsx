/** Owned concern: orchestrate the Canvas viewport presenter, lifecycle, and presentation view. */
import { useCanvasCreation } from './useCanvasCreation';
import {
  useReactFlow,
  type Edge,
  type Node,
  type NodeTypes,
  type MiniMapProps,
  type ReactFlowProps,
} from '@xyflow/react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  type DragEventHandler,
  type ReactNode,
} from 'react';

import type { GraphNodeOperationalDetail } from '../../plugins/graph/graphNodeCardStrategyContracts';
import type { NodeKindRegistration } from '../../plugins/nodeTypeContracts';
import { normalizeCanvasPaletteId, type CanvasHexColor } from './canvasPalette';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { formatCanvasCopyTemplate } from './canvasCopyFormatting';
import type { CreateCanvasAuthoringNode } from './canvasGraphHandlerContracts';
import type {
  CanvasInspectorCommand,
  CanvasInspectorResource,
} from '../../stores/canvasInspectorTarget';
import { projectCanvasGraphFilterPresentation } from './canvasGraphFilterPresentation';
import { projectCanvasGraphSearchPresentation } from './canvasGraphSearchPresentation';
import { projectCanvasCompactedSources } from './canvasFlowSourceGroups';
import { useCanvasCardDensity } from './CanvasCardDensity';
import {
  createCanvasNodeContextSurfaceState,
  reduceCanvasNodeContextSurface,
} from './canvasNodeContextSurfaceModel';
import { CanvasViewportSurfaceView } from './CanvasViewportSurfaceView';
import { resolveCanvasKeyboardAction } from './canvasViewportInteraction';
import { FlowViewDensityContext } from './flowViews/FlowViewProject';
import { CanvasGraphExplorer } from './explorer/CanvasGraphExplorer';
import type {
  CanvasExplorerActivityRail,
  CanvasExplorerProjectWorkspace,
} from './explorer/CanvasExplorer.types';
import { focusCanvasViewportNode } from './canvasViewportNodeFocus';
import { InspectorRelationshipHighlight } from '../../components/inspector/InspectorRelationshipHighlight';
import { InspectorRelationshipFocusContext } from '../../components/inspector/inspectorRelationshipFocusContext';
import { resolveCanvasViewportStyle } from './canvasViewportStyle';
import {
  useCanvasContextMenuPresenter,
  type CanvasContextMenuPresenter,
} from './useCanvasContextMenuPresenter';
import { useCanvasGraphSearchActivation } from './useCanvasGraphSearchActivation';
import { useCanvasGraphFilterController } from './useCanvasGraphFilterController';
import { useCanvasGraphSearchController } from './useCanvasGraphSearchController';
import { useCanvasViewportLifecycle } from './useCanvasViewportLifecycle';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import type { CanvasEdgeCommandRunner } from './useCanvasEdgeCommandRunner';
import type { CanonicalNode } from '../../types/canonical';
import type { PlanRunReadinessReadModel } from './canvasPlanReadiness';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';

type CanvasViewportProps = {
  readonly previewReadiness?: PlanRunReadinessReadModel;
  readonly canEditEdges: boolean;
  readonly canMoveNodes?: boolean;
  readonly referencePlacementScope?: string;
  readonly canSelectNodes?: boolean;
  readonly nodesWithImpact: Node[];
  readonly sourceCatalogue?: readonly CanonicalNode[];
  readonly sourceCatalogueCanvasId?: string;
  readonly onInspectNode: CanvasInspectorCommand;
  readonly onRemoveEmptyModel?: (nodeId: string) => void;
  readonly inspectorTarget?: CanvasInspectorResource | null;
  readonly inspectionRequest?: number;
  readonly catalogueScopeKey?: string;
  readonly sqlReferenceScopeKey?: string;
  readonly edges: Edge[];
  readonly nodeTypes: NodeTypes;
  readonly gridSize: number;
  readonly canvasPalette: CanvasHexColor;
  readonly canvasGridVisible: boolean;
  readonly canvasGridColor: CanvasHexColor;
  readonly canvasSnapToGrid: boolean;
  readonly viewport: { x: number; y: number; zoom: number } | null;
  readonly onNodesChange: NonNullable<ReactFlowProps<Node, Edge>['onNodesChange']>;
  readonly onEdgesChange: NonNullable<ReactFlowProps<Node, Edge>['onEdgesChange']>;
  readonly onSetEdgeExecutionGate?: CanvasEdgeCommandRunner['setExecutionGate'];
  readonly onConnect?: NonNullable<ReactFlowProps<Node, Edge>['onConnect']>;
  readonly onReconnect?: NonNullable<ReactFlowProps<Node, Edge>['onReconnect']>;
  readonly onViewportChange: (viewport: { x: number; y: number; zoom: number }) => void;
  readonly onNodeDragStop: NonNullable<ReactFlowProps<Node, Edge>['onNodeDragStop']>;
  readonly onDrop: DragEventHandler<HTMLDivElement>;
  readonly onDragOver: DragEventHandler<HTMLDivElement>;
  readonly frozenNodeIds?: ReadonlySet<string>;
  readonly onToggleFrozenNode?: (nodeId: string) => void;
  readonly authoringNodeKinds: readonly NodeKindRegistration[];
  readonly onCreateAuthoringNode?: CreateCanvasAuthoringNode;
  readonly importedNodeFocusIds: string[];
  readonly onImportedNodeFocusComplete: () => void;
  readonly onImpactFocusNodeChange?: (nodeId: string | null) => void;
  readonly canOpenSourceImport?: boolean;
  readonly onOpenSourceImport?: (flowPosition?: { x: number; y: number }) => void;
  readonly onManageConnections?: () => void;
  readonly canOpenCanvasSettings?: boolean;
  readonly onOpenCanvasSettings?: () => void;
  readonly contextMenuPresenter?: CanvasContextMenuPresenter;
  readonly externalNodeSurfaceActive?: boolean;
  readonly workspaceTask?: ReactNode;
  readonly projectFiles?: CanvasExplorerProjectWorkspace;
  readonly activityRail?: CanvasExplorerActivityRail;
  readonly wrapInspector?: (surface: ReactNode) => ReactNode;
};

type CanvasViewportWithPresenterProps = CanvasViewportProps &
  Readonly<{
    contextMenuPresenter: CanvasContextMenuPresenter;
  }>;

type CanvasViewportNodeActionProjector = (nodes: readonly Node[]) => Node[];

function createCanvasViewportNodeActionProjector({
  closeNodeHealthPopover,
  openNodeHealthPopover,
  filterByTag,
  getTagFilterLabel,
}: Readonly<{
  closeNodeHealthPopover: (restoreTriggerFocus?: boolean) => void;
  openNodeHealthPopover: (
    nodeId: string,
    detail: GraphNodeOperationalDetail,
    anchorElement: HTMLElement
  ) => void;
  filterByTag: (tag: string) => void;
  getTagFilterLabel: (tag: string) => string;
}>): CanvasViewportNodeActionProjector {
  const projectedNodes = new WeakMap<Node, Node>();

  return (nodes) =>
    nodes.map((node) => {
      const previousProjection = projectedNodes.get(node);
      if (previousProjection != null) {
        return previousProjection;
      }

      const nodeData = node.data as Record<string, unknown>;
      const inspectNode =
        typeof nodeData.onInspectNode === 'function'
          ? (nodeData.onInspectNode as (...args: unknown[]) => void)
          : null;
      const openSourceDataSample =
        typeof nodeData.onOpenSourceDataSample === 'function'
          ? (nodeData.onOpenSourceDataSample as (...args: unknown[]) => void)
          : null;
      const projection: Node = {
        ...node,
        data: {
          ...node.data,
          ...(inspectNode == null
            ? {}
            : {
                onInspectNode: (...args: unknown[]) => {
                  closeNodeHealthPopover();
                  inspectNode(...args);
                },
              }),
          ...(openSourceDataSample == null
            ? {}
            : {
                onOpenSourceDataSample: (...args: unknown[]) => {
                  closeNodeHealthPopover(false);
                  openSourceDataSample(...args);
                },
              }),
          onOpenOperationalDetails: (
            detail: GraphNodeOperationalDetail,
            anchorElement: HTMLElement
          ) => openNodeHealthPopover(node.id, detail, anchorElement),
          onFilterByTag: filterByTag,
          getTagFilterLabel,
        },
      };
      projectedNodes.set(node, projection);
      return projection;
    });
}

type CanvasViewportProjectedNodeReference = Readonly<{
  liveNode: Node;
  semanticNode: Node;
  projectedNode: Node;
}>;

function canvasViewportSemanticInputsEqual(left: readonly Node[], right: readonly Node[]): boolean {
  return (
    left.length === right.length &&
    left.every((node, index) => {
      const candidate = right[index];
      return (
        candidate != null &&
        node.id === candidate.id &&
        node.data === candidate.data &&
        node.ariaLabel === candidate.ariaLabel &&
        node.className === candidate.className
      );
    })
  );
}

function useCanvasViewportSemanticNodes(nodes: Node[]): Node[] {
  const semanticNodesRef = useRef(nodes);
  if (!canvasViewportSemanticInputsEqual(semanticNodesRef.current, nodes)) {
    semanticNodesRef.current = nodes;
  }
  return semanticNodesRef.current;
}

function useCanvasViewportLiveGeometry(semanticNodes: Node[], liveNodes: Node[]): Node[] {
  const projectedNodesRef = useRef<ReadonlyMap<string, CanvasViewportProjectedNodeReference>>(
    new Map()
  );

  return useMemo(() => {
    const previousNodes = projectedNodesRef.current;
    const liveNodesById = new Map(liveNodes.map((node) => [node.id, node] as const));
    const nextNodes = new Map<string, CanvasViewportProjectedNodeReference>();
    const projectedNodes = semanticNodes.map((semanticNode) => {
      const liveNode = liveNodesById.get(semanticNode.id);
      if (liveNode == null) {
        throw new Error('Canvas viewport semantic projection omitted live node ' + semanticNode.id);
      }

      const previousNode = previousNodes.get(semanticNode.id);
      const projectedNode =
        previousNode?.liveNode === liveNode && previousNode.semanticNode === semanticNode
          ? previousNode.projectedNode
          : {
              ...liveNode,
              ariaLabel: semanticNode.ariaLabel,
              className: semanticNode.className,
              data: semanticNode.data,
              ...(semanticNode.hidden === true ? { hidden: true } : {}),
            };
      nextNodes.set(semanticNode.id, { liveNode, semanticNode, projectedNode });
      return projectedNode;
    });

    projectedNodesRef.current = nextNodes;
    return projectedNodes;
  }, [liveNodes, semanticNodes]);
}

function CanvasViewportWithPresenter({
  contextMenuPresenter,
  ...props
}: CanvasViewportWithPresenterProps): JSX.Element {
  const reactFlow = useReactFlow<Node, Edge>();
  const applicationLanguage = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasViewCopy(applicationLanguage);
  const canSelectNodes = props.canSelectNodes ?? props.canEditEdges;
  const graphSearchActivationPort = useMemo(
    function createSearchActivationPort() {
      return { fitView: reactFlow.fitView, onNodesChange: props.onNodesChange };
    },
    [props.onNodesChange, reactFlow.fitView]
  );
  const viewportRef = useRef<HTMLDivElement>(null);
  useCanvasCreation(props, contextMenuPresenter, viewportRef, reactFlow.screenToFlowPosition);
  const externalSurfaceActive = props.externalNodeSurfaceActive ?? false;
  const [nodeContextSurfaceState, dispatchNodeContextSurface] = useReducer(
    reduceCanvasNodeContextSurface,
    undefined,
    createCanvasNodeContextSurfaceState
  );
  const nodeHealthPopoverModel =
    nodeContextSurfaceState.activeSurface.kind === 'health'
      ? nodeContextSurfaceState.activeSurface.model
      : null;
  const nodeHealthPopoverTriggerRef = useRef<HTMLElement | null>(null);
  const resolvedCanvasPalette = normalizeCanvasPaletteId(props.canvasPalette);
  const canvasStyle = resolveCanvasViewportStyle(resolvedCanvasPalette, props.gridSize, {
    gridVisible: props.canvasGridVisible,
    gridColor: props.canvasGridColor,
  });
  const closeNodeHealthPopover = useCallback(function closeNodeHealthPopoverCallback(
    restoreTriggerFocus = false
  ) {
    dispatchNodeContextSurface({ type: 'close-transient-surface' });
    const trigger = nodeHealthPopoverTriggerRef.current;
    nodeHealthPopoverTriggerRef.current = null;
    if (restoreTriggerFocus && trigger?.isConnected) {
      trigger.focus();
    }
  }, []);

  const openNodeHealthPopover = useCallback(
    function openNodeHealthPopoverCallback(
      nodeId: string,
      detail: GraphNodeOperationalDetail,
      anchorElement: HTMLElement
    ) {
      if (nodeContextSurfaceState.externalSurfaceActive) {
        return;
      }
      const anchorRect = anchorElement.getBoundingClientRect();
      const viewportRect = viewportRef.current?.getBoundingClientRect();
      nodeHealthPopoverTriggerRef.current = anchorElement;
      dispatchNodeContextSurface({
        type: 'open-health',
        model: {
          nodeId,
          detail,
          position: {
            x: Math.max(8, anchorRect.left - (viewportRect?.left ?? 0)),
            y: Math.max(8, anchorRect.bottom - (viewportRect?.top ?? 0) + 8),
          },
        },
      });
    },
    [nodeContextSurfaceState.externalSurfaceActive]
  );

  useEffect(
    function synchronizeExternalSurface() {
      if (externalSurfaceActive) {
        nodeHealthPopoverTriggerRef.current = null;
      }
      dispatchNodeContextSurface({
        type: 'synchronize-external-surface',
        active: externalSurfaceActive,
      });
    },
    [externalSurfaceActive]
  );

  const semanticViewportNodes = useCanvasViewportSemanticNodes(props.nodesWithImpact);
  const graphFilterController = useCanvasGraphFilterController({
    nodes: semanticViewportNodes,
  });
  const getTagFilterLabel = useCallback(
    function getTagFilterLabelCallback(tag: string) {
      return formatCanvasCopyTemplate(copy.canvasGraphFilterByTagLabelTemplate, { tag });
    },
    [copy.canvasGraphFilterByTagLabelTemplate]
  );
  const projectNodeActions = useMemo(
    function projectNodeActionsCallback() {
      return createCanvasViewportNodeActionProjector({
        closeNodeHealthPopover,
        openNodeHealthPopover,
        filterByTag: graphFilterController.filterByTag,
        getTagFilterLabel,
      });
    },
    [
      closeNodeHealthPopover,
      getTagFilterLabel,
      graphFilterController.filterByTag,
      openNodeHealthPopover,
    ]
  );
  const nodesWithViewportActions = useMemo(
    function nodesWithViewportActionsCallback() {
      return projectNodeActions(semanticViewportNodes);
    },
    [projectNodeActions, semanticViewportNodes]
  );
  const graphFilterPresentation = useMemo(
    function graphFilterPresentationCallback() {
      return projectCanvasGraphFilterPresentation({
        nodes: nodesWithViewportActions,
        edges: props.edges,
        result: graphFilterController.result,
      });
    },
    [graphFilterController.result, nodesWithViewportActions, props.edges]
  );
  const graphFilterMatchingNodeIds = useMemo(
    function graphFilterMatchingNodeIdsCallback() {
      return new Set(graphFilterController.result.matchingNodeIds);
    },
    [graphFilterController.result.matchingNodeIds]
  );
  const graphSearchNodes = useMemo(
    function graphSearchNodesCallback() {
      return graphFilterController.result.status === 'idle'
        ? nodesWithViewportActions
        : nodesWithViewportActions.filter((node) => graphFilterMatchingNodeIds.has(node.id));
    },
    [graphFilterController.result.status, graphFilterMatchingNodeIds, nodesWithViewportActions]
  );
  const graphSearchController = useCanvasGraphSearchController({ nodes: graphSearchNodes });

  const density = useCanvasCardDensity(
    props.sourceCatalogueCanvasId == null
      ? undefined
      : JSON.stringify([props.catalogueScopeKey, props.sourceCatalogueCanvasId]),
    props.viewport?.zoom
  );
  const graphSearchPresentation = useMemo(
    function graphSearchPresentationCallback() {
      const presentation = projectCanvasGraphSearchPresentation({
        nodes: graphFilterPresentation.nodes,
        edges: graphFilterPresentation.edges,
        status: graphSearchController.model.status,
        matchingNodeIds: graphSearchController.matchingNodeIds,
        activeNodeId: graphSearchController.model.activeNodeId,
      });
      return graphSearchController.model.status === 'idle' &&
        graphFilterController.result.status === 'idle'
        ? projectCanvasCompactedSources(
            presentation,
            density.sourceDisplay,
            density.toggleFileSources
          )
        : presentation;
    },
    [
      density.sourceDisplay,
      density.toggleFileSources,
      graphSearchController.matchingNodeIds,
      graphSearchController.model.activeNodeId,
      graphSearchController.model.status,
      graphFilterController.result.status,
      graphFilterPresentation.edges,
      graphFilterPresentation.nodes,
    ]
  );
  const renderedNodes = useCanvasViewportLiveGeometry(
    graphSearchPresentation.nodes,
    props.nodesWithImpact
  );
  const viewportFocusRef = useRef({
    nodes: renderedNodes,
    selectNode: canSelectNodes,
    port: graphSearchActivationPort,
  });
  useLayoutEffect(
    function commitViewportFocus() {
      viewportFocusRef.current = {
        nodes: renderedNodes,
        selectNode: canSelectNodes,
        port: graphSearchActivationPort,
      };
    },
    [canSelectNodes, graphSearchActivationPort, renderedNodes]
  );
  // XYFlow retains the first callback; read the latest committed focus inputs.
  const focusRenderedNode = useCallback(function focusRenderedNodeCallback(nodeId: string) {
    return focusCanvasViewportNode({ nodeId, ...viewportFocusRef.current });
  }, []);
  const handleMiniMapNodeClick = useCallback<NonNullable<MiniMapProps<Node>['onNodeClick']>>(
    function handleMiniMapNodeClickCallback(_event, node) {
      return focusRenderedNode(node.id);
    },
    [focusRenderedNode]
  );

  useEffect(
    function retainHealthPopoverOwner() {
      if (nodeHealthPopoverModel == null) {
        return;
      }

      const popoverOwnerStillExists = semanticViewportNodes.some(
        (node) => node.id === nodeHealthPopoverModel.nodeId
      );
      if (!popoverOwnerStillExists) {
        nodeHealthPopoverTriggerRef.current = null;
        dispatchNodeContextSurface({
          type: 'remove-node',
          nodeId: nodeHealthPopoverModel.nodeId,
        });
      }
    },
    [nodeHealthPopoverModel, semanticViewportNodes]
  );

  useEffect(
    function observeHealthDismissal() {
      if (nodeHealthPopoverModel == null) {
        return;
      }

      const closeOnOutsidePointerDown = (event: PointerEvent): void => {
        const viewportElement = viewportRef.current;
        const eventTarget = event.target;
        const popoverElement = viewportElement?.querySelector(
          '[data-slot="graph-node-health-popover"]'
        );
        if (popoverElement == null) return;
        if (!(eventTarget instanceof globalThis.Node)) return;
        if (!popoverElement.contains(eventTarget)) closeNodeHealthPopover(false);
      };
      const closeOnEscape = (event: KeyboardEvent): void => {
        if (resolveCanvasKeyboardAction(event) === 'dismiss') {
          closeNodeHealthPopover(true);
        }
      };

      document.addEventListener('pointerdown', closeOnOutsidePointerDown, true);
      document.addEventListener('keydown', closeOnEscape);
      return () => {
        document.removeEventListener('pointerdown', closeOnOutsidePointerDown, true);
        document.removeEventListener('keydown', closeOnEscape);
      };
    },
    [closeNodeHealthPopover, nodeHealthPopoverModel]
  );

  useCanvasGraphSearchActivation({
    activeNodeId: graphSearchController.model.activeNodeId,
    nodes: props.nodesWithImpact,
    canSelectNodes,
    port: graphSearchActivationPort,
  });

  useCanvasViewportLifecycle({ viewportRef, canvasStyle });

  const focusOutput = useCallback(
    (id: string) => {
      const focus = () => {
        if (!focusRenderedNode(id)) return false;
        focusAfterCanvasNavigation('[data-slot="shell-preview-command"]');
        return true;
      };
      if (focus()) return;
      graphFilterController.clear();
      requestAnimationFrame(focus);
    },
    [focusRenderedNode, graphFilterController]
  );

  const surface = (
    <CanvasViewportSurfaceView
      key={JSON.stringify([props.catalogueScopeKey, props.canMoveNodes ?? props.canEditEdges])}
      canvasId={props.sourceCatalogueCanvasId}
      density={density}
      viewportRef={viewportRef}
      resolvedCanvasPalette={resolvedCanvasPalette}
      canEditEdges={props.canEditEdges}
      canDeleteWithKeyboard={
        (props.canEditEdges || props.referencePlacementScope != null) && !externalSurfaceActive
      }
      canMoveNodes={props.canMoveNodes ?? props.canEditEdges}
      canSelectNodes={canSelectNodes}
      nodesWithImpact={renderedNodes}
      edges={graphSearchPresentation.edges}
      nodeTypes={props.nodeTypes}
      gridSize={props.gridSize}
      canvasSnapToGrid={props.canvasSnapToGrid}
      inspectOutput={selectedOutputInspection(props)}
      inspection={inspectedPlacement(props)}
      previewReadiness={props.previewReadiness}
      onFocusOutput={focusOutput}
      viewport={props.viewport}
      onNodesChange={props.onNodesChange}
      onEdgesChange={props.onEdgesChange}
      {...(props.onConnect == null ? {} : { onConnect: props.onConnect })}
      {...(props.onReconnect == null ? {} : { onReconnect: props.onReconnect })}
      onViewportChange={props.onViewportChange}
      onNodeDragStop={props.onNodeDragStop}
      onDrop={props.onDrop}
      onDragOver={props.onDragOver}
      contextMenuPresenter={contextMenuPresenter}
      contextSurfaceLabel={copy.canvasViewportContextSurfaceLabel}
      contextMenuLabel={copy.canvasContextMenuLabel}
      nodeHealthPopoverModel={nodeHealthPopoverModel}
      onCloseNodeHealthPopover={closeNodeHealthPopover}
      onImpactFocusNodeChange={props.onImpactFocusNodeChange}
      onMiniMapNodeClick={handleMiniMapNodeClick}
      graphSearchController={graphSearchController}
      graphFilterController={graphFilterController}
      copy={copy}
    />
  );
  return (
    <FlowViewDensityContext.Provider value={density}>
      <CanvasGraphExplorer
        workspaceTask={props.workspaceTask}
        projectFiles={props.projectFiles}
        activityRail={props.activityRail}
        catalogue={props.sourceCatalogue}
        sourceCatalogueCanvasId={props.sourceCatalogueCanvasId}
        canPlaceSource={props.canEditEdges}
        onRemoveEmptyModel={props.canEditEdges ? props.onRemoveEmptyModel : undefined}
        referencePlacementScope={props.referencePlacementScope}
        importedSourceIds={props.importedNodeFocusIds}
        onImportFocusComplete={props.onImportedNodeFocusComplete}
        onInspectNode={props.onInspectNode}
        inspectorTarget={props.inspectorTarget}
        catalogueScopeKey={props.catalogueScopeKey}
        sqlReferenceScopeKey={props.sqlReferenceScopeKey}
        onImport={props.canOpenSourceImport ? props.onOpenSourceImport : undefined}
        onManageConnections={props.canOpenSourceImport ? props.onManageConnections : undefined}
      >
        <InspectorRelationshipFocusContext.Provider value={focusRenderedNode}>
          <InspectorRelationshipHighlight
            documentKey={JSON.stringify([props.catalogueScopeKey, props.sourceCatalogueCanvasId])}
            inspectedId={
              props.inspectorTarget?.kind === 'canonical-node'
                ? (props.inspectorTarget.placementId ?? props.inspectorTarget.nodeId)
                : undefined
            }
            edges={props.edges}
          >
            {props.wrapInspector?.(surface) ?? surface}
          </InspectorRelationshipHighlight>
        </InspectorRelationshipFocusContext.Provider>
      </CanvasGraphExplorer>
    </FlowViewDensityContext.Provider>
  );
}

function inspectedPlacement({ inspectorTarget, inspectionRequest }: CanvasViewportProps) {
  if (inspectorTarget?.kind !== 'canonical-node' || inspectionRequest == null) return undefined;
  return { id: inspectorTarget.placementId ?? inspectorTarget.nodeId, request: inspectionRequest };
}

function selectedOutputInspection({
  inspectorTarget,
  sourceCatalogue,
  onInspectNode,
}: CanvasViewportProps): (() => void) | undefined {
  if (inspectorTarget?.kind !== 'canonical-node') return undefined;
  const node = sourceCatalogue?.find(({ id }) => id === inspectorTarget.nodeId);
  if (node?.role !== 'transform') return undefined;
  return () => void onInspectNode(inspectorTarget, 'columns');
}

function CanvasViewportLocalPresenter(props: CanvasViewportProps): JSX.Element {
  const reactFlow = useReactFlow<Node, Edge>();
  const contextMenuPresenter = useCanvasContextMenuPresenter({
    canEditEdges: props.canEditEdges,
    canOpenSourceImport: props.canOpenSourceImport,
    canOpenCanvasSettings: props.canOpenCanvasSettings,
    authoringNodeKinds: props.authoringNodeKinds,
    screenToFlowPosition: (screenPosition) => reactFlow.screenToFlowPosition(screenPosition),
    onCreateAuthoringNode: props.onCreateAuthoringNode,
    onEdgesChange: props.onEdgesChange,
    onSetEdgeExecutionGate: props.onSetEdgeExecutionGate,
    onOpenSourceImport: props.onOpenSourceImport,
    onOpenCanvasSettings: props.onOpenCanvasSettings,
  });

  return <CanvasViewportWithPresenter {...props} contextMenuPresenter={contextMenuPresenter} />;
}

export default function CanvasViewport(props: CanvasViewportProps): JSX.Element {
  if (props.contextMenuPresenter != null) {
    return (
      <CanvasViewportWithPresenter {...props} contextMenuPresenter={props.contextMenuPresenter} />
    );
  }

  return <CanvasViewportLocalPresenter {...props} />;
}

export type { CanvasViewportProps };
