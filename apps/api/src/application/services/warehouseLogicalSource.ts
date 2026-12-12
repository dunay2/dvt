/** Resolve a unique imported source, including instances, within the persisted graph. */
import {
  ConnectedSourceRefSchema,
  workspaceNodeDefinitionId,
  type ConnectedSourceRef,
  type WorkspaceGraphAuthoringCanvasWorkspace,
  type WorkspaceGraphAuthoringDraft,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

import {
  WarehouseSourceRebindBindingConflictError,
  WarehouseSourceRebindNodeNotFoundError,
} from '../ports/warehouseSourceRebind.js';

const SOURCE_PLUGIN_ID = 'dvt.warehouse-source';

export type LocatedSource = Readonly<{
  canvasId: string;
  canvas: WorkspaceGraphAuthoringCanvasWorkspace;
  node: WorkspaceGraphAuthoringNode;
}>;

export function persistedSourceBinding(
  draft: WorkspaceGraphAuthoringDraft,
  nodeId: string
): ConnectedSourceRef {
  return readConnectedSourceRef(locateLogicalSource(draft, nodeId).node);
}

export function locateLogicalSource(
  draft: WorkspaceGraphAuthoringDraft,
  nodeId: string
): LocatedSource {
  const matches = (draft.canvases ?? []).flatMap((canvas) => {
    const node = locateSourceDefinition(canvas.nodes, nodeId);
    return node == null ? [] : [{ canvasId: canvas.canvas.id, canvas, node }];
  });
  if (matches.length > 1) {
    throw new WarehouseSourceRebindBindingConflictError(
      'A logical Source ID must belong to exactly one Canvas.'
    );
  }
  const match = matches[0];
  if (match != null) return assertImportedSource(match);

  const node = locateSourceDefinition(draft.nodes, nodeId);
  const canvasId = draft.canvas.id;
  if (node == null || canvasId == null) throw new WarehouseSourceRebindNodeNotFoundError(nodeId);
  return assertImportedSource({
    canvasId,
    canvas: {
      canvas: { ...draft.canvas, id: canvasId },
      nodeIds: draft.nodeIds,
      nodePositions: draft.nodePositions,
      nodes: draft.nodes,
      edges: draft.edges,
    },
    node,
  });
}

function locateSourceDefinition(
  nodes: readonly WorkspaceGraphAuthoringNode[],
  nodeId: string
): WorkspaceGraphAuthoringNode | undefined {
  const node = nodes.find((candidate) => candidate.id === nodeId);
  const definitionId = workspaceNodeDefinitionId(node);
  return definitionId == null ? node : nodes.find((candidate) => candidate.id === definitionId);
}

function assertImportedSource(located: LocatedSource): LocatedSource {
  if (located.node.pluginId !== SOURCE_PLUGIN_ID || located.node.kind !== 'dvt:source') {
    throw new WarehouseSourceRebindNodeNotFoundError(located.node.id);
  }
  return located;
}

export function readConnectedSourceRef(node: WorkspaceGraphAuthoringNode): ConnectedSourceRef {
  const parsed = ConnectedSourceRefSchema.safeParse(node.metadata?.connectedSourceRef);
  if (!parsed.success || node.metadata?.sourceObjectId !== undefined) {
    throw new WarehouseSourceRebindBindingConflictError(
      'The logical Source does not have one canonical ConnectedSourceRef binding.'
    );
  }
  return parsed.data;
}

export function assertBindingAvailable(
  canvas: WorkspaceGraphAuthoringCanvasWorkspace,
  nodeId: string,
  targetRef: ConnectedSourceRef
): void {
  const targetKey = jcsCanonicalize(targetRef);
  for (const candidate of canvas.nodes) {
    if (candidate.id === nodeId || candidate.kind !== 'dvt:source') continue;
    const parsed = ConnectedSourceRefSchema.safeParse(candidate.metadata?.connectedSourceRef);
    if (parsed.success && jcsCanonicalize(parsed.data) === targetKey) {
      throw new WarehouseSourceRebindBindingConflictError(
        'Another logical Source already owns the requested connected binding in this Canvas.'
      );
    }
  }
}
