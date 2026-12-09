/** Apply an accepted edge transaction while preserving concurrent local draft state. */
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Connection, Edge } from '@xyflow/react';
import type { WorkspaceGraphAuthoringEdgeExecutionGateCommand } from '@dvt/contracts';
import { canvasDraftSession, type CanvasDraftSession } from './canvasDraftSession';
import { canvasGraphLifecycle } from './canvasGraphLifecycle';
import {
  resolveCanvasEdgeCreationTransaction,
  resolveCanvasEdgeReconnectTransaction,
  type CanvasEdgeAdmissionRejection,
  type CanvasEdgeAdmissionTransaction,
} from './canvasEdgeAdmissionTransaction';
import type { PluginPortMap } from '../../plugins/contracts/ConnectionRules';
import type { CanonicalNode } from '../../types/canonical';
import type { ObserveCanvasDbtOutput } from '../../ports/dbtSelectedModelAnalysis';

export function applyAcceptedEdgeTransaction(args: {
  transaction: Extract<CanvasEdgeAdmissionTransaction, { outcome: 'created' | 'reconnected' }>;
  baselineDraftSession: CanvasDraftSession;
  latestEdgesRef: MutableRefObject<Edge[]>;
  latestDraftSessionRef: MutableRefObject<CanvasDraftSession>;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  setDraftSession: Dispatch<SetStateAction<CanvasDraftSession>>;
}) {
  const changedNodes = Object.entries(args.transaction.draftSession.localNodeCatalog ?? {})
    .filter(([nodeId, node]) => args.baselineDraftSession.localNodeCatalog?.[nodeId] !== node)
    .map(([, node]) => node);
  args.latestEdgesRef.current = args.transaction.edges;
  args.latestDraftSessionRef.current = args.transaction.draftSession;
  args.setEdges(args.transaction.edges);
  args.setDraftSession((currentDraftSession) => {
    let nextDraftSession = canvasGraphLifecycle.edge.replaceVisible(
      currentDraftSession,
      args.transaction.edges
    );
    for (const node of changedNodes) {
      nextDraftSession = args.transaction.draftSession.workingSet.visibleNodeIds.includes(node.id)
        ? canvasDraftSession.workingSet.upsertNode(nextDraftSession, node)
        : canvasDraftSession.workingSet.updateNodeDefinition(nextDraftSession, node);
    }
    args.latestDraftSessionRef.current = nextDraftSession;
    return nextDraftSession;
  });
}

type EdgeAdmissionPolicy = {
  canEditEdges: boolean;
  pluginPortMap: PluginPortMap;
  canonicalNodesById: Map<string, CanonicalNode>;
  observeOutput?: ObserveCanvasDbtOutput;
};

export type CanvasEdgeCommand = {
  connection: Connection;
  edge?: Edge;
  onNoop?: (rejection: CanvasEdgeAdmissionRejection) => void;
  onAccepted?: () => void;
};

type EdgeCommandContext = Omit<
  Parameters<typeof applyAcceptedEdgeTransaction>[0],
  'transaction' | 'baselineDraftSession'
> & {
  policy: EdgeAdmissionPolicy;
  latestPolicy: Readonly<{ current: EdgeAdmissionPolicy }>;
  active: Readonly<{ current: boolean }>;
};

function hasCurrentEdgePolicy(context: EdgeCommandContext): boolean {
  return context.active.current && context.latestPolicy.current === context.policy;
}

function retainsGraph(
  context: EdgeCommandContext,
  draftSession: CanvasDraftSession,
  edges: Edge[]
): boolean {
  if (!hasCurrentEdgePolicy(context)) return false;
  return (
    context.latestDraftSessionRef.current === draftSession &&
    context.latestEdgesRef.current === edges
  );
}

function publishEdgeAdmission(
  command: CanvasEdgeCommand,
  context: EdgeCommandContext,
  baselineDraftSession: CanvasDraftSession,
  transaction: CanvasEdgeAdmissionTransaction
): CanvasEdgeAdmissionTransaction {
  if (transaction.outcome === 'noop') {
    command.onNoop?.(transaction.rejection);
  } else {
    applyAcceptedEdgeTransaction({ ...context, transaction, baselineDraftSession });
    command.onAccepted?.();
  }
  return transaction;
}

export async function runCanvasEdgeAdmission(
  command: CanvasEdgeCommand,
  context: EdgeCommandContext
): Promise<CanvasEdgeAdmissionTransaction> {
  const { connection, edge, onNoop } = command;
  const graphChanged = { outcome: 'noop', rejection: { code: 'graph_changed' } } as const;
  if (!hasCurrentEdgePolicy(context) || !context.policy.canEditEdges) return graphChanged;

  const baselineDraftSession = context.latestDraftSessionRef.current;
  const baselineEdges = context.latestEdgesRef.current;
  const request = {
    ...context.policy,
    connection,
    draftSession: baselineDraftSession,
    edges: baselineEdges,
  };
  const transaction =
    edge == null
      ? await resolveCanvasEdgeCreationTransaction(request)
      : await resolveCanvasEdgeReconnectTransaction({ ...request, edge });

  if (!retainsGraph(context, baselineDraftSession, baselineEdges)) {
    if (context.active.current) onNoop?.(graphChanged.rejection);
    return graphChanged;
  }
  return publishEdgeAdmission(command, context, baselineDraftSession, transaction);
}

export function applyCanvasEdgeGate(
  command: {
    sourceId: string;
    targetId: string;
    gate: WorkspaceGraphAuthoringEdgeExecutionGateCommand;
  },
  latestDraftSessionRef: MutableRefObject<CanvasDraftSession>,
  setDraftSession: Dispatch<SetStateAction<CanvasDraftSession>>
): boolean {
  const currentDraftSession = latestDraftSessionRef.current;
  const nextDraftSession = canvasDraftSession.workingSet.setEdgeExecutionGate(
    currentDraftSession,
    command
  );
  if (nextDraftSession === currentDraftSession) return false;

  latestDraftSessionRef.current = nextDraftSession;
  setDraftSession((currentSession) => {
    const updatedSession = canvasDraftSession.workingSet.setEdgeExecutionGate(
      currentSession,
      command
    );
    latestDraftSessionRef.current = updatedSession;
    return updatedSession;
  });
  return true;
}
