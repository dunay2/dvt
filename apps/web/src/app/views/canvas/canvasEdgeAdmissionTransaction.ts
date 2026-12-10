/** Owned concern: admit graph connections and prepare their source output atomically. */
import type { Connection, Edge } from '@xyflow/react';

import type { PluginPortMap } from '../../plugins/contracts/ConnectionRules';
import type { CanonicalNode } from '../../types/canonical';
import { resolveCanvasDraftNodes } from './canvasDraftNodeCatalog';
import {
  createConnection,
  reconnectConnection,
  type CanvasConnectionRejection,
} from './canvasConnectionAggregate';
import { canvasGraphLifecycle } from './canvasGraphLifecycle';
import { canvasDraftSession, type CanvasDraftSession } from './canvasDraftSession';
import { reconcileDbtModelConnectedOrigin } from './canvasDbtAuthoringModel';
import { prepareCanvasDbtEdgeOutput } from './canvasDbtEdgeOutput';
import type { ObserveCanvasDbtOutput } from '../../ports/dbtSelectedModelAnalysis';

type CanvasEdgeAdmissionTransactionState = {
  canonicalNodesById: Map<string, CanonicalNode>;
  draftSession: CanvasDraftSession;
  edges: Edge[];
  pluginPortMap: PluginPortMap;
  observeOutput?: ObserveCanvasDbtOutput;
  signal?: AbortSignal;
};

type ResolveCanvasEdgeCreationTransactionArgs = CanvasEdgeAdmissionTransactionState & {
  connection: Connection;
};

type ResolveCanvasEdgeReconnectTransactionArgs = CanvasEdgeAdmissionTransactionState & {
  edge: Edge;
  connection: Connection;
};

export type CanvasEdgeAdmissionRejection =
  CanvasConnectionRejection | { code: 'dbt_output_unavailable' };

export type CanvasEdgeAdmissionTransaction =
  | {
      outcome: 'noop';
      rejection: CanvasEdgeAdmissionRejection;
    }
  | {
      outcome: 'created' | 'reconnected';
      edges: Edge[];
      draftSession: CanvasDraftSession;
    };

type AcceptedCanvasEdgeAdmissionTransaction = Exclude<
  CanvasEdgeAdmissionTransaction,
  { outcome: 'noop' }
>;

function buildAcceptedEdgeTransaction(args: {
  outcome: 'created' | 'reconnected';
  draftSession: CanvasDraftSession;
  nextEdges: Edge[];
}): AcceptedCanvasEdgeAdmissionTransaction {
  return {
    outcome: args.outcome,
    edges: args.nextEdges,
    draftSession: canvasGraphLifecycle.edge.replaceVisible(args.draftSession, args.nextEdges),
  };
}

async function admitConnectedEdge(
  args: ResolveCanvasEdgeCreationTransactionArgs & {
    outcome: 'created' | 'reconnected';
    nextEdges: Edge[];
  }
): Promise<CanvasEdgeAdmissionTransaction> {
  const { source, target } = args.connection;
  const draftSession =
    source == null
      ? args.draftSession
      : await prepareCanvasDbtEdgeOutput({ ...args, sourceId: source });
  if (draftSession == null)
    return { outcome: 'noop', rejection: { code: 'dbt_output_unavailable' } };
  const transaction = buildAcceptedEdgeTransaction({ ...args, draftSession });
  if (target == null) return transaction;
  return applyConnectedDbtModelOrigin({
    transaction,
    canonicalNodesById: args.canonicalNodesById,
    targetNodeId: target,
  });
}

function applyConnectedDbtModelOrigin(args: {
  transaction: AcceptedCanvasEdgeAdmissionTransaction;
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  targetNodeId: string;
}): AcceptedCanvasEdgeAdmissionTransaction {
  const nodes = resolveCanvasDraftNodes(args.transaction.draftSession, args.canonicalNodesById);
  const targetNode = nodes.find((node) => node.id === args.targetNodeId);
  if (targetNode == null) return args.transaction;

  const reconciledNode = reconcileDbtModelConnectedOrigin({
    node: targetNode,
    nodes,
    edges: args.transaction.draftSession.workingSet.visibleEdges,
  });
  if (reconciledNode === targetNode) return args.transaction;

  return {
    ...args.transaction,
    draftSession: canvasDraftSession.workingSet.upsertNode(
      args.transaction.draftSession,
      reconciledNode
    ),
  };
}

export async function resolveCanvasEdgeCreationTransaction(
  args: ResolveCanvasEdgeCreationTransactionArgs
): Promise<CanvasEdgeAdmissionTransaction> {
  const result = createConnection(args);

  if (result.outcome === 'rejected') {
    return {
      outcome: 'noop',
      rejection: result.rejection,
    };
  }

  return admitConnectedEdge({ ...args, outcome: 'created', nextEdges: result.nextEdges });
}

export async function resolveCanvasEdgeReconnectTransaction(
  args: ResolveCanvasEdgeReconnectTransactionArgs
): Promise<CanvasEdgeAdmissionTransaction> {
  const result = reconnectConnection(args);

  if (result.outcome === 'rejected') {
    return {
      outcome: 'noop',
      rejection: result.rejection,
    };
  }

  return admitConnectedEdge({ ...args, outcome: 'reconnected', nextEdges: result.nextEdges });
}
