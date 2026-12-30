/**
Owned concern: orchestrate the read-only external dbt project-file authority read model.
@baseline InspectCanvasNode: only fresh analysis may confirm removal of the active file inspector.
@decision Delegate scoped file-editor continuity without retaining graph or execution membership.
@consequence Invalid SQL stays repairable in Code while Preview and Run consume actual analysis.
@version 1.0.1
 */
import type { Node, NodeTypes } from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { CanvasInspectorCommand } from '../../stores/canvasInspectorTarget';

import DbtNodeComponent, { type DbtNodeData } from '../../components/canvas/DbtNodeComponent';
import type { DbtProjectFilesAuthorityBinding } from '../../ports/dbtProjectGraph';
import { getRegisteredPluginIds } from '../../plugins/registry';
import { getGraphNodeCardStrategies } from '../../plugins/graphStrategyRegistry';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type { ImportSourcesResult, WorkspaceFileSaveReceipt } from '../../ports/workspace';
import { createCanvasExecutionSelectionIntent } from '../../types/canvasExecutionSelection';
import { workspaceFailureReason } from '../../services/workspace/workspaceFailure';
import { useDbtProjectGraphQuery } from '../../queries/dbtProjectQueries';
import { useCapabilitiesQuery } from '../../queries/useCapabilitiesQuery';
import {
  buildDbtProjectFileInitialNodePositions,
  mergeDbtProjectFileNodePositions,
} from './dbtProjectFileLayout';
import { deriveExecutionScope } from './canvasDraftScope';
import { projectDbtProjectGraphToCanonicalCanvas } from './dbtProjectFileProjection';
import { useCanvasLayoutPersistence } from './useCanvasLayoutPersistence';
import { useCanvasStoreFacade } from './useCanvasStoreFacade';
import { useCanvasViewportGraphModel } from './useCanvasViewportGraphModel';
import { useDbtProjectFileExecution } from './useDbtProjectFileExecution';
import {
  applyDbtExecutionSelectionToggle,
  canOfferDbtExecutionSelectionToggle,
} from './dbtExecutionScopePolicy';
import { projectDbtCodeReconciliationOutcome } from './dbtProjectCodeReconciliation';
import { projectCanvasNodeAccessibleHealth } from './canvasNodeMapper';
import { useDbtProjectFileInspector } from './useDbtProjectFileInspector';
import { useDbtProjectFileWorkbenchSession } from './useDbtProjectFileWorkbenchSession';
import { useCanvasViewportProjection } from './CanvasViewportProjection';
import { useDbtProjectFilePlacements } from './useDbtProjectFilePlacements';
import {
  setCanvasColumnDisclosure,
  useCanvasZoomColumnDisclosure,
} from './useCanvasZoomColumnDisclosure';

const EMPTY_NODE_POSITIONS: Record<string, { x: number; y: number }> = {};
const EMPTY_FROZEN_NODE_IDS: readonly string[] = [];
const EMPTY_CANONICAL_NODES: CanonicalNode[] = [];
const EMPTY_CANONICAL_EDGES: CanonicalEdge[] = [];
const DBT_PROJECT_FILE_NODE_TYPES: NodeTypes = {
  dbtNode: DbtNodeComponent,
};

function buildLayoutKey(
  workspaceLayoutKey: string,
  authorityBinding: DbtProjectFilesAuthorityBinding
): string {
  return [
    workspaceLayoutKey,
    'canvas',
    authorityBinding.canvasId,
    'authority',
    authorityBinding.authority.kind,
    'root',
    authorityBinding.authority.projectRoot,
  ].join('::');
}

function buildCanonicalNodeMap(
  nodes: readonly CanonicalNode[]
): ReadonlyMap<string, CanonicalNode> {
  return new Map(nodes.map((node) => [node.id, node]));
}

function buildCanonicalEdgeIdMap(edges: readonly CanonicalEdge[]): ReadonlyMap<string, string> {
  return new Map(edges.map((edge) => [`${edge.sourceId}::${edge.targetId}`, edge.id]));
}

export function resolveDbtProjectFileSourceImportFocus(
  authorityBinding: DbtProjectFilesAuthorityBinding,
  result: ImportSourcesResult
): string[] | null {
  if (result.outcome.kind !== 'dbt-project-files') return null;
  if (result.authorityBinding.canvasId !== authorityBinding.canvasId) return null;
  if (result.authorityBinding.authority.kind !== 'dbt-project-files') return null;
  if (result.authorityBinding.authority.projectRoot !== authorityBinding.authority.projectRoot)
    return null;

  return [...result.outcome.projectedSourceUniqueIds];
}

export function useDbtProjectFilesAuthorityController(
  authorityBinding: DbtProjectFilesAuthorityBinding
) {
  const capabilitiesQuery = useCapabilitiesQuery();
  const runtimeCapabilities = capabilitiesQuery.data;
  const query = useDbtProjectGraphQuery(authorityBinding);
  const store = useCanvasStoreFacade();
  const {
    _hasHydrated,
    canvasLayouts,
    canvasPalette,
    canvasGridColor,
    canvasGridVisible,
    canvasSnapToGrid,
    columnLevelLineageEnabled,
    focusMode,
    gridSize,
    hideInspectorPanel,
    impactOverlayEnabled,
    inspectorNodeId,
    inspectorPanelVisible,
    inspectorPreferredTabId,
    inspectorPreferredTabRequestId,
    setCanvasGridColor,
    setCanvasGridVisible,
    setCanvasPalette,
    setCanvasNodePositions,
    setCanvasSnapToGrid,
    setCanvasViewport,
    setGridSize,
    setInspectorNode,
    showInspectorPanel,
    toggleColumnLevelLineage,
    toggleFrozenCanvasNode,
    toggleImpactOverlay,
    workspaceLayoutKey,
  } = store;
  const [importedNodeFocusIds, setImportedNodeFocusIds] = useState<string[]>([]);
  const layoutKey = useMemo(
    () => buildLayoutKey(workspaceLayoutKey, authorityBinding),
    [authorityBinding, workspaceLayoutKey]
  );
  const persistedLayout = canvasLayouts[layoutKey];
  const persistedNodePositions = persistedLayout?.nodePositions ?? EMPTY_NODE_POSITIONS;
  const persistedViewport = persistedLayout?.viewport ?? null;
  const frozenNodeIdsSource = persistedLayout?.frozenNodeIds ?? EMPTY_FROZEN_NODE_IDS;
  const frozenNodeIds = useMemo(() => new Set(frozenNodeIdsSource), [frozenNodeIdsSource]);
  const projection = useMemo(
    () => (query.data == null ? null : projectDbtProjectGraphToCanonicalCanvas(query.data)),
    [query.data]
  );
  const canonicalNodes = projection?.nodes ?? EMPTY_CANONICAL_NODES;
  const canonicalEdges = projection?.edges ?? EMPTY_CANONICAL_EDGES;
  const analysisFresh = query.isSuccess && query.data.freshness === 'fresh';
  const canPlaceReferences = _hasHydrated && analysisFresh;
  const placements = useDbtProjectFilePlacements({
    layoutKey,
    resources: canonicalNodes,
    canPlaceReferences,
  });
  const placedNodesById = useMemo(
    () => buildCanonicalNodeMap(placements.nodes),
    [placements.nodes]
  );
  const placedNodeIds = useMemo(() => placements.nodes.map((node) => node.id), [placements.nodes]);
  const initialNodePositions = useMemo(
    () => buildDbtProjectFileInitialNodePositions(canonicalNodes, canonicalEdges),
    [canonicalEdges, canonicalNodes]
  );
  const viewportNodePositions = useMemo(
    () => mergeDbtProjectFileNodePositions(initialNodePositions, persistedNodePositions),
    [initialNodePositions, persistedNodePositions]
  );
  const canonicalNodesById = useMemo(() => buildCanonicalNodeMap(canonicalNodes), [canonicalNodes]);
  const workbenchSession = useDbtProjectFileWorkbenchSession({
    ownerKey: layoutKey,
    nodesById: canonicalNodesById,
    setInspectorNode,
    showInspectorPanel,
    hideInspectorPanel,
  });
  const { openNodeWorkbench } = workbenchSession;
  const owner = useMemo(() => ({ layoutKey }), [layoutKey]);
  const currentOwner = useRef(owner);
  currentOwner.current = owner;
  const inspectCatalogueResource = useCallback<CanvasInspectorCommand>(
    (request, preferredTabId) => {
      if (!hasFileModelAuthority(request, authorityBinding)) return false;
      const node =
        typeof request === 'object' && request.kind === 'dbt-file-model'
          ? request.uniqueId
          : request;
      const capturedOwner = owner;
      return openNodeWorkbench(
        node,
        preferredTabId as Parameters<typeof openNodeWorkbench>[1]
      ).catch(() => {
        if (currentOwner.current === capturedOwner)
          toast.error('Properties could not be opened. Please try again.');
        return false;
      });
    },
    [authorityBinding, openNodeWorkbench, owner]
  );
  const inspectorNode = useDbtProjectFileInspector({
    authorityKey: layoutKey,
    inspectorNodeId,
    inspectorVisible: inspectorPanelVisible,
    analysisFresh,
    nodesById: canonicalNodesById,
  });
  const canonicalEdgeIdBySignature = useMemo(
    () => buildCanonicalEdgeIdMap(canonicalEdges),
    [canonicalEdges]
  );
  const visibleNodeIds = useMemo(() => canonicalNodes.map((node) => node.id), [canonicalNodes]);
  const executionScope = useMemo(
    () =>
      deriveExecutionScope({
        visibleNodeIds,
        selectionIntent: store.executionSelectionIntent,
      }),
    [store.executionSelectionIntent, visibleNodeIds]
  );
  const executionSelectionIntent = useMemo(
    () =>
      createCanvasExecutionSelectionIntent(
        executionScope.requestedNodeIds,
        executionScope.selectionMode
      ),
    [executionScope.requestedNodeIds, executionScope.selectionMode]
  );
  const visibleEdges = useMemo(
    () =>
      canonicalEdges.map((edge) => ({
        sourceId: edge.sourceId,
        targetId: edge.targetId,
      })),
    [canonicalEdges]
  );
  const graphModel = useCanvasViewportGraphModel({
    visibleNodeIds: placedNodeIds,
    visibleEdges,
    canonicalNodesById: placedNodesById,
    canonicalEdgeIdBySignature,
    columnLevelLineageEnabled,
    persistedNodePositions: viewportNodePositions,
    frozenNodeIds,
  });
  const persistence = useCanvasLayoutPersistence({
    hasHydrated: _hasHydrated,
    isGraphQueryPending: query.isPending,
    workspaceLayoutKey: layoutKey,
    nodes: graphModel.nodes,
    persistedViewport,
    persistedNodePositions,
    setCanvasViewport,
    setCanvasNodePositions,
  });
  const execution = useDbtProjectFileExecution({
    projection: query.data ?? null,
    canonicalNodes,
    canonicalEdges,
    selectionIntent: executionSelectionIntent,
    workspaceNodeIds: visibleNodeIds,
    store,
    refetchProjectGraph: query.refetch,
  });
  const selectedNodeIds = execution.commandSelection ?? executionScope.selectedNodeIds;
  const { executionSelectableNodeIds, executionSelectionRecovery } = execution;
  const refetchProjectGraph = query.refetch;
  const refreshProjectGraphSource = useCallback(async () => {
    const result = await refetchProjectGraph();
    if (!result.isSuccess || result.data == null) {
      throw result.error ?? new Error('The refreshed dbt project graph is unavailable.');
    }
    return result.data;
  }, [refetchProjectGraph]);
  const refreshProjectGraph = useCallback(async () => {
    return projectDbtProjectGraphToCanonicalCanvas(await refreshProjectGraphSource());
  }, [refreshProjectGraphSource]);
  const refreshProjectGraphAfterMutation = useCallback(async (): Promise<void> => {
    await refreshProjectGraph();
  }, [refreshProjectGraph]);
  const reconcileCodeFilePersistence = useCallback(
    async (_receipt: WorkspaceFileSaveReceipt) => {
      return projectDbtCodeReconciliationOutcome(await refreshProjectGraphSource());
    },
    [refreshProjectGraphSource]
  );
  const reloadNodeDescription = useCallback(
    async (nodeId: string): Promise<string | null> => {
      const refreshedProjection = await refreshProjectGraph();
      const refreshedNode = refreshedProjection.nodes.find((node) => node.id === nodeId);
      if (refreshedNode == null) {
        throw new Error(`The refreshed dbt resource is unavailable: ${nodeId}`);
      }
      return refreshedNode.description ?? null;
    },
    [refreshProjectGraph]
  );
  const graphNodeCardStrategies = useMemo(
    () => getGraphNodeCardStrategies(runtimeCapabilities),
    [runtimeCapabilities]
  );
  const { setNodes } = graphModel;
  const onManualDisclosureChange = useCallback(
    (nodeId: string, expanded: boolean): void => {
      setNodes((nodes) => setCanvasColumnDisclosure(nodes, nodeId, expanded));
    },
    [setNodes]
  );
  const { atMaximumZoom } = useCanvasViewportProjection();
  const disclosure = useCanvasZoomColumnDisclosure(
    graphModel.nodes,
    atMaximumZoom,
    onManualDisclosureChange,
    layoutKey
  );
  const nodesWithCommands = useMemo<Node[]>(
    () =>
      disclosure.nodes.map((node) => {
        const resourceId = placements.definitionIdByInstanceId.get(node.id) ?? node.id;
        const isInstance = placements.definitionIdByInstanceId.has(node.id);
        const placedNode = { ...node, deletable: isInstance };
        const data: DbtNodeData = {
          ...(node.data as DbtNodeData),
          runtimeCapabilities,
          canMutateGraph: false,
          canRemovePlacement: isInstance,
          onRemoveNode: isInstance ? placements.removeInstance : undefined,
          selectedForExecution: selectedNodeIds.includes(resourceId),
          onInspectNode: (_nodeId, preferredTabId) => {
            // The shared adapter catches current-owner failures and cancels abandoned handoffs.
            void inspectCatalogueResource(
              isInstance
                ? { kind: 'canonical-node', nodeId: resourceId, placementId: node.id }
                : resourceId,
              preferredTabId
            );
          },
          canOpenNodeCode: node.data.path != null,
          onColumnDisclosureChange: disclosure.onColumnDisclosureChange,
          onToggleNodeSelection:
            execution.canSelectExecution &&
            canOfferDbtExecutionSelectionToggle({
              isExecutableRoot: executionSelectableNodeIds.has(resourceId),
              selectedForExecution: selectedNodeIds.includes(resourceId),
            })
              ? (_nodeId: string, shouldSelect: boolean) => {
                  store.setExecutionSelectionIntent(
                    applyDbtExecutionSelectionToggle({
                      requestedNodeIds: executionScope.requestedNodeIds,
                      nodeId: resourceId,
                      shouldSelect,
                    })
                  );
                }
              : undefined,
        };
        const canonicalNode = placedNodesById.get(node.id);

        return canonicalNode == null
          ? { ...placedNode, data }
          : projectCanvasNodeAccessibleHealth({
              node: placedNode,
              canonicalNode,
              data,
              graphNodeCardStrategies,
            });
      }),
    [
      placedNodesById,
      placements.definitionIdByInstanceId,
      placements.removeInstance,
      execution.canSelectExecution,
      executionSelectableNodeIds,
      executionScope.requestedNodeIds,
      graphNodeCardStrategies,
      disclosure.nodes,
      disclosure.onColumnDisclosureChange,
      inspectCatalogueResource,
      runtimeCapabilities,
      selectedNodeIds,
      store.setExecutionSelectionIntent,
    ]
  );

  useEffect(() => {
    if (analysisFresh && inspectorNodeId != null && inspectorNode == null) {
      setInspectorNode(null);
      hideInspectorPanel();
    }
  }, [analysisFresh, hideInspectorPanel, inspectorNode, inspectorNodeId, setInspectorNode]);

  const handleSourceImportComplete = useCallback(
    (result: ImportSourcesResult) => {
      const nextFocusIds = resolveDbtProjectFileSourceImportFocus(authorityBinding, result);
      if (nextFocusIds == null) {
        return;
      }

      void query.refetch().then((refreshResult) => {
        if (refreshResult.isSuccess) {
          setImportedNodeFocusIds(nextFocusIds);
        }
      });
    },
    [authorityBinding, query]
  );

  return {
    ...workbenchSession,
    authorityBinding,
    workspaceLayoutKey,
    query,
    graphRead:
      query.status === 'error'
        ? { status: 'error' as const, reason: workspaceFailureReason(query.error) }
        : query,
    projection,
    layoutKey,
    refreshProjectGraphAfterMutation,
    reconcileCodeFilePersistence,
    reloadNodeDescription,
    canonicalNodes,
    canonicalEdges,
    inspectorNode,
    nodesWithCommands,
    edges: graphModel.edges,
    nodeTypes: DBT_PROJECT_FILE_NODE_TYPES,
    persistedViewport,
    frozenNodeIds,
    referencePlacementScope: canPlaceReferences ? layoutKey : undefined,
    importedNodeFocusIds,
    presentation: {
      inspectorTarget: store.inspectorTarget,
      focusMode,
      inspectorPanelVisible,
      inspectorPreferredTabId,
      inspectorPreferredTabRequestId,
      gridSize,
      canvasPalette,
      canvasGridVisible,
      canvasGridColor,
      canvasSnapToGrid,
      impactOverlayEnabled,
      columnLevelLineageEnabled,
    },
    execution,
    executionSelectionRecovery: executionSelectionRecovery.model,
    currentPlan: store.currentPlan,
    activeRunId: store.currentRun?.runId ?? null,
    registeredPlugins: getRegisteredPluginIds(runtimeCapabilities),
    runtimeCapabilities,
    graphCommands: {
      onInspectNode: inspectCatalogueResource,
      onNodesChange: (changes: Parameters<typeof graphModel.onNodesChange>[0]) => {
        const accepted = placements.applyNodeChanges(changes);
        if (accepted.length > 0) graphModel.onNodesChange(accepted);
      },
      onNodeDragStop: persistence.handleNodeDragStop,
      onEdgesChange: (changes: Parameters<typeof graphModel.onEdgesChange>[0]) => {
        const accepted = changes.filter((change) => change.type !== 'remove');
        if (accepted.length > 0) graphModel.onEdgesChange(accepted);
      },
      onViewportChange: persistence.handleViewportChange,
      onDrop: placements.onDrop,
      onDragOver: placements.onDragOver,
      onToggleFrozenNode: (nodeId: string) => toggleFrozenCanvasNode(layoutKey, nodeId),
      onSourceImportComplete: handleSourceImportComplete,
      onImportedNodeFocusComplete: () => setImportedNodeFocusIds([]),
    },
    chromeCommands: {
      onHideInspector: workbenchSession.closeNodeWorkbench,
      onShowInspector: showInspectorPanel,
      onToggleImpact: toggleImpactOverlay,
      onToggleColumns: toggleColumnLevelLineage,
      onGridSizeChange: setGridSize,
      onCanvasPaletteChange: setCanvasPalette,
      onToggleGridVisible: () => setCanvasGridVisible(!canvasGridVisible),
      onGridColorChange: setCanvasGridColor,
      onToggleSnapToGrid: () => setCanvasSnapToGrid(!canvasSnapToGrid),
      onReloadLatestDraft: () => {
        void query.refetch();
      },
      onPreviewExecutionPlan: () => {
        void execution.handlePreviewExecutionPlan();
      },
      onRun: () => {
        void execution.handleStartRun();
      },
      executionSelectionRecovery: executionSelectionRecovery.commands,
    },
    canvasCommands: {},
  };
}

function hasFileModelAuthority(
  request: Parameters<CanvasInspectorCommand>[0],
  binding: DbtProjectFilesAuthorityBinding
): boolean {
  if (typeof request === 'string') return true;
  if (request.kind !== 'dbt-file-model') return true;
  if (request.binding.canvasId !== binding.canvasId) return false;
  return request.binding.authority.projectRoot === binding.authority.projectRoot;
}
