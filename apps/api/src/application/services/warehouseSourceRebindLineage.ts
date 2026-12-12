/** Update only the semantic authorities of the source and its downstream occurrences. */
import {
  WorkspaceGraphAuthoringDraftSchema,
  type RelationalSourceObject,
  type WorkspaceGraphAuthoringDraft,
  DVT_TRANSFORM_AUTHORING_AUTHORITY_METADATA_KEY,
  DvtTransformAuthoringAuthorityV1Schema,
  rebindDvtSubstraitSemanticSourceRefV1,
  workspaceNodeDefinitionId,
  type ConnectedSourceRef,
  type WorkspaceGraphAuthoringCanvasWorkspace,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

import { WarehouseSourceRebindBindingConflictError } from '../ports/warehouseSourceRebind.js';

import type { LocatedSource } from './warehouseLogicalSource.js';
import { readPersistedColumns } from './warehouseSourceRebindColumns.js';

export function rebindDraft(input: {
  draft: WorkspaceGraphAuthoringDraft;
  located: LocatedSource;
  currentRef: ConnectedSourceRef;
  nextRef: ConnectedSourceRef;
  targetObject: RelationalSourceObject;
  connectionName: string;
  databaseUser: string;
}): WorkspaceGraphAuthoringDraft {
  const reachableNodeIds = collectReachableNodeIds(input.located.canvas, input.located.node.id);
  const nodes = input.located.canvas.nodes.map((node) => {
    const reboundNode = node.id === input.located.node.id ? rebindSourceNode(node, input) : node;
    return reachableNodeIds.has(node.id)
      ? rebindNodeSemanticAuthority(reboundNode, input.currentRef, input.nextRef)
      : reboundNode;
  });
  const nextCanvas = { ...input.located.canvas, nodes };
  const targetIsTopLevel = input.draft.canvas.id === input.located.canvasId;
  return WorkspaceGraphAuthoringDraftSchema.parse({
    ...input.draft,
    ...(targetIsTopLevel
      ? {
          canvas: nextCanvas.canvas,
          nodeIds: nextCanvas.nodeIds,
          nodePositions: nextCanvas.nodePositions,
          nodes: nextCanvas.nodes,
          edges: nextCanvas.edges,
        }
      : {}),
    ...(input.draft.canvases == null
      ? {}
      : {
          canvases: input.draft.canvases.map((canvas) =>
            canvas.canvas.id === input.located.canvasId ? nextCanvas : canvas
          ),
        }),
  });
}

function rebindSourceNode(
  node: WorkspaceGraphAuthoringNode,
  input: {
    targetObject: RelationalSourceObject;
    nextRef: ConnectedSourceRef;
    connectionName: string;
    databaseUser: string;
  }
): WorkspaceGraphAuthoringNode {
  const { sourceComment: _previousSourceComment, ...metadata } = node.metadata ?? {};
  const commentsByName = new Map(
    input.targetObject.columns?.map((column) => [column.name, column.comment])
  );
  const columns = readPersistedColumns(node).map(({ comment: _previousComment, ...column }) => {
    const comment = commentsByName.get(column.name);
    return { ...column, ...(comment === undefined ? {} : { comment }) };
  });
  return {
    ...node,
    metadata: {
      ...metadata,
      connectedSourceRef: input.nextRef,
      connectionName: input.connectionName,
      databaseUser: input.databaseUser,
      database: input.targetObject.locator.catalog,
      schema: input.targetObject.locator.schema,
      tableIdentifier: input.targetObject.locator.name,
      relationType: input.targetObject.locator.relationType,
      sourceMetricEvidence: input.targetObject.metricEvidence,
      ...(input.targetObject.comment === undefined
        ? {}
        : { sourceComment: input.targetObject.comment }),
      columns,
    },
  };
}

function collectReachableNodeIds(
  canvas: WorkspaceGraphAuthoringCanvasWorkspace,
  sourceNodeId: string
): ReadonlySet<string> {
  const reachable = new Set<string>([
    sourceNodeId,
    ...canvas.nodes
      .filter((node) => workspaceNodeDefinitionId(node) === sourceNodeId)
      .map((node) => node.id),
  ]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const edge of canvas.edges) {
      if (reachable.has(edge.sourceId) && !reachable.has(edge.targetId)) {
        reachable.add(edge.targetId);
        changed = true;
      }
    }
  }
  return reachable;
}

function rebindNodeSemanticAuthority(
  node: WorkspaceGraphAuthoringNode,
  currentRef: ConnectedSourceRef,
  nextRef: ConnectedSourceRef
): WorkspaceGraphAuthoringNode {
  const rawAuthority = node.metadata?.[DVT_TRANSFORM_AUTHORING_AUTHORITY_METADATA_KEY];
  if (rawAuthority === undefined) return node;
  const parsed = DvtTransformAuthoringAuthorityV1Schema.safeParse(rawAuthority);
  if (!parsed.success) {
    throw new WarehouseSourceRebindBindingConflictError(
      'A reachable semantic document is invalid and cannot be rebound safely.'
    );
  }
  const semanticDocument = rebindDvtSubstraitSemanticSourceRefV1(
    parsed.data.semanticDocument,
    currentRef,
    nextRef
  );
  if (jcsCanonicalize(semanticDocument) === jcsCanonicalize(parsed.data.semanticDocument))
    return node;
  return {
    ...node,
    metadata: {
      ...node.metadata,
      [DVT_TRANSFORM_AUTHORING_AUTHORITY_METADATA_KEY]:
        DvtTransformAuthoringAuthorityV1Schema.parse({
          ...parsed.data,
          semanticDocument,
        }),
    },
  };
}
