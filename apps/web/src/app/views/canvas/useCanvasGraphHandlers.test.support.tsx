import { CanvasViewportProjection } from './CanvasViewportProjection';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { toast } from 'sonner';
import { vi, type Mock } from 'vitest';

import { ReactFlowProvider, type Edge, type Node, type ReactFlowInstance } from '@xyflow/react';

import type { ConnectionRuleResult, PluginPortMap } from '../../plugins/contracts/ConnectionRules';
import type { RuntimeCapabilities } from '../../plugins/registry';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type { CanvasDraftSession } from './canvasDraftSession';
import { useCanvasGraphHandlers } from './useCanvasGraphHandlers';

const graphHandlersTestDoubles = vi.hoisted(() => ({
  screenToFlowPosition: vi.fn<ReactFlowInstance<Node, Edge>['screenToFlowPosition']>(
    (position) => position
  ),
  evaluateConnection: vi.fn<
    (
      source: CanonicalNode,
      target: CanonicalNode,
      currentEdges: readonly CanonicalEdge[],
      pluginPorts: PluginPortMap
    ) => ConnectionRuleResult
  >(() => ({ allowed: true })),
}));

// This double proves delegation only; the live source-import proof owns viewport geometry.
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return {
    ...actual,
    useReactFlow: () => ({
      ...actual.useReactFlow(),
      screenToFlowPosition: graphHandlersTestDoubles.screenToFlowPosition,
    }),
  };
});

export const graphHandlerScreenToFlowPosition = graphHandlersTestDoubles.screenToFlowPosition;

vi.mock('../../plugins/contracts/ConnectionRules', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../plugins/contracts/ConnectionRules')>();
  return {
    ...actual,
    evaluateConnection: graphHandlersTestDoubles.evaluateConnection,
  };
});

vi.mock('../../plugins/nodeTypeRegistry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../plugins/nodeTypeRegistry')>();
  return {
    ...actual,
    resolveCanvasEdgeType: () => 'lineage',
  };
});

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  },
}));

export const toastState = toast as unknown as {
  error: Mock;
  success: Mock;
  info: Mock;
};

type LatestHook = ReturnType<typeof useCanvasGraphHandlers> | null;

export function buildCanonicalNode(id: string, role: CanonicalNode['role']): CanonicalNode {
  return {
    id,
    name: id,
    pluginId: 'dvt',
    kind: role === 'input' ? 'dvt:source' : role === 'output' ? 'dvt:sink' : 'dvt:transform',
    role,
    status: 'idle',
    tags: [],
  };
}

export function buildDraftSession(): CanvasDraftSession {
  return {
    syncState: 'editing',
    baseline: {
      record: null,
    },
    draftRevision: 'rev-1',
    workingSet: {
      visibleNodeIds: ['source-node', 'sink-node'],
      visibleEdges: [],
      pendingExplicitNodeIds: [],
    },
  };
}

type RenderGraphHandlersHookArgs = {
  canEditEdges: boolean;
  allowsCanonicalNode?: (node: CanonicalNode) => boolean;
  runtimeCapabilities?: RuntimeCapabilities;
  graphStrategy?: {
    parseDropPayload: (dataTransfer: DataTransfer) => CanonicalNode | null;
  };
  canonicalNodes?: CanonicalNode[];
  nodes?: Node[];
  edges?: Edge[];
  draftSession?: CanvasDraftSession;
  selectedNodeIds?: string[];
  inspectorNodeId?: string | null;
  focusMode?: boolean;
  inspectorPanelVisible?: boolean;
  columnLevelLineageEnabled?: boolean;
  gridSize?: number;
  canvasSnapToGrid?: boolean;
  setNodes?: Mock;
  setEdges?: Mock;
  setDraftSession?: Mock;
  setSelectedNodes?: Mock;
  reconcileSelectionAfterNodeRemoval?: Mock;
  setInspectorNode?: Mock;
  toggleInspectorPanel?: Mock;
  onLayoutComplete?: Mock;
};

export function renderGraphHandlersHook({
  canEditEdges,
  allowsCanonicalNode = () => true,
  runtimeCapabilities,
  graphStrategy,
  canonicalNodes = [
    buildCanonicalNode('source-node', 'input'),
    buildCanonicalNode('sink-node', 'transform'),
  ],
  nodes = [
    { id: 'source-node', data: { name: 'source-node' }, position: { x: 0, y: 0 } },
    { id: 'sink-node', data: { name: 'sink-node' }, position: { x: 1, y: 1 } },
  ],
  edges = [],
  draftSession = buildDraftSession(),
  selectedNodeIds = [],
  inspectorNodeId = null,
  focusMode = false,
  inspectorPanelVisible = true,
  columnLevelLineageEnabled = false,
  gridSize = 20,
  canvasSnapToGrid = false,
  setNodes = vi.fn(),
  setEdges = vi.fn(),
  setDraftSession = vi.fn(),
  setSelectedNodes = vi.fn(),
  reconcileSelectionAfterNodeRemoval = setSelectedNodes,
  setInspectorNode = vi.fn(),
  toggleInspectorPanel = vi.fn(),
  onLayoutComplete = vi.fn(),
}: RenderGraphHandlersHookArgs): {
  latest: () => LatestHook;
  render: (nextNodes?: Node[]) => Promise<void>;
  cleanup: () => void;
  setNodes: Mock;
  setEdges: Mock;
  setDraftSession: Mock;
  setSelectedNodes: Mock;
  setInspectorNode: Mock;
  toggleInspectorPanel: Mock;
  onLayoutComplete: Mock;
} {
  const canonicalNodesById = new Map(canonicalNodes.map((node) => [node.id, node]));
  let currentNodes = nodes;
  let currentDraftSession = draftSession;
  const runDraftSessionCommand = ((
    command: (session: CanvasDraftSession) => {
      outcome: string;
      draftSession?: CanvasDraftSession;
    }
  ) => {
    const result = command(currentDraftSession);
    if (result.outcome === 'applied' && result.draftSession != null) {
      currentDraftSession = result.draftSession;
      setDraftSession(() => currentDraftSession);
    }
    return { ...result, draft: currentDraftSession };
  }) as import('./useCanvasWorkspaceDraftSession').CanvasDraftSessionCommandRunner;
  let latest: LatestHook = null;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);

  function HookHost(): null {
    latest = useCanvasGraphHandlers({
      graphStrategy: {
        id: 'transformation',
        mapNodeToCanonical: () => null,
        mapEdgeToCanonical: () => null,
        parseDropPayload: graphStrategy?.parseDropPayload ?? (() => null),
      },
      canonicalNodesById,
      edges,
      nodes: currentNodes,
      selectedNodeIds,
      inspectorNodeId,
      draftSession,
      canEditEdges,
      gridSize,
      canvasSnapToGrid,
      runtimeCapabilities,
      allowsCanonicalNode,
      focusMode,
      inspectorPanelVisible,
      columnLevelLineageEnabled,
      setNodes,
      setEdges,
      setDraftSession,
      runDraftSessionCommand,
      setSelectedNodes,
      reconcileSelectionAfterNodeRemoval,
      setInspectorNode,
      toggleInspectorPanel,
      onLayoutComplete,
    });
    return null;
  }

  return {
    latest: () => latest,
    render: async (nextNodes) => {
      if (nextNodes != null) currentNodes = nextNodes;
      await act(async () => {
        root.render(
          <ReactFlowProvider>
            <CanvasViewportProjection>
              <HookHost />
            </CanvasViewportProjection>
          </ReactFlowProvider>
        );
      });
    },
    cleanup: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
    setNodes,
    setEdges,
    setDraftSession,
    setSelectedNodes,
    setInspectorNode,
    toggleInspectorPanel,
    onLayoutComplete,
  };
}

export function resetGraphHandlersTestDoubles() {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  graphHandlersTestDoubles.evaluateConnection.mockReset();
  graphHandlersTestDoubles.evaluateConnection.mockReturnValue({ allowed: true });
  graphHandlersTestDoubles.screenToFlowPosition.mockReset();
  graphHandlersTestDoubles.screenToFlowPosition.mockImplementation((position) => position);
  toastState.error.mockReset();
  toastState.success.mockReset();
  toastState.info.mockReset();
}

export function restoreGraphHandlersTestDoubles() {
  vi.clearAllMocks();
  vi.useRealTimers();
}

export function rejectGraphHandlerConnectionWith(
  rejection: Exclude<ConnectionRuleResult, { allowed: true }>
) {
  graphHandlersTestDoubles.evaluateConnection.mockReturnValue(rejection);
}

export function evaluateGraphHandlerConnectionWith(
  implementation: (
    source: CanonicalNode,
    target: CanonicalNode,
    pluginPorts: PluginPortMap
  ) => ConnectionRuleResult
) {
  graphHandlersTestDoubles.evaluateConnection.mockImplementation(
    (source, target, _currentEdges, pluginPorts) => implementation(source, target, pluginPorts)
  );
}
