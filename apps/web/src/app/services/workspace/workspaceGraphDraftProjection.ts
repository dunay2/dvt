/** Owned concern: project the protected workspace-graph-draft boundary into route-facing draft and semantic graph models. */
import { resolvePostgresWorkspaceNodeInstances } from '@dvt/postgres-projection';
import {
  type WorkspaceGraphAuthoringDraft,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';

import type { CanonicalEdge, CanonicalNode, PluginNodeKind } from '../../types/canonical';
import { migrateWorkspaceProducerInputs } from './workspaceProducerInputMigration';

export type CanvasAuthoringSemanticGraph = {
  canonicalNodes: CanonicalNode[];
  canonicalEdges: CanonicalEdge[];
};

function createDraftEdgeId(fromNodeId: string, toNodeId: string): string {
  return `draft_edge_${fromNodeId}_${toNodeId}`;
}

function isPluginNodeKind(value: string): value is PluginNodeKind {
  return value.includes(':');
}

function toPluginNodeKind(node: WorkspaceGraphAuthoringNode): CanonicalNode['kind'] {
  if (isPluginNodeKind(node.kind)) {
    return node.kind;
  }

  return `${node.pluginId}:${node.kind}`;
}

function instanceReferences(node: WorkspaceGraphAuthoringNode) {
  return {
    ...(node.sourceDefinitionId == null ? {} : { sourceDefinitionId: node.sourceDefinitionId }),
    ...(node.definitionId == null ? {} : { definitionId: node.definitionId }),
    ...(node.instancePublication == null ? {} : { instancePublication: node.instancePublication }),
    ...(node.instanceSource == null ? {} : { instanceSource: node.instanceSource }),
  };
}

export function projectAuthoringNodeToCanonical(node: WorkspaceGraphAuthoringNode): CanonicalNode {
  const canonicalNode: CanonicalNode = {
    id: node.id,
    ...instanceReferences(node),
    name: node.name,
    pluginId: node.pluginId,
    kind: toPluginNodeKind(node),
    role: node.role,
    status: node.status,
    tags: [...node.tags],
  };

  if (node.path != null) {
    canonicalNode.path = node.path;
  }
  if (node.description != null) {
    canonicalNode.description = node.description;
  }
  if (node.lastDuration != null) {
    canonicalNode.lastDuration = node.lastDuration;
  }
  if (node.lastCost != null) {
    canonicalNode.lastCost = node.lastCost;
  }
  if (node.metadata != null) {
    canonicalNode.metadata = { ...node.metadata };
  }

  return canonicalNode;
}

function buildCanonicalEdgeProjection(
  edge: WorkspaceGraphAuthoringDraft['edges'][number]
): CanonicalEdge {
  const canonicalEdge: CanonicalEdge = {
    id: edge.id || createDraftEdgeId(edge.sourceId, edge.targetId),
    sourceId: edge.sourceId,
    targetId: edge.targetId,
    relation: edge.relation,
  };

  if (edge.metadata != null) {
    canonicalEdge.metadata = { ...edge.metadata };
  }

  return canonicalEdge;
}

export function projectWorkspaceGraphAuthoringDraftSemanticGraph(
  draft: WorkspaceGraphAuthoringDraft
): CanvasAuthoringSemanticGraph {
  return {
    canonicalNodes: migrateWorkspaceProducerInputs(
      resolvePostgresWorkspaceNodeInstances(draft.nodes).map((node) =>
        projectAuthoringNodeToCanonical(node)
      ),
      draft.edges
    ),
    canonicalEdges: draft.edges.map((edge) => buildCanonicalEdgeProjection(edge)),
  };
}
