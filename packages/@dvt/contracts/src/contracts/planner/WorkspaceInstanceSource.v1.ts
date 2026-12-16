/**
 * Owned concern: Structural eligibility is shared by persisted references and the PostgreSQL projector.
 * @baseline ADR-0035: Resolve source overrides within the versioned workspace graph draft.
 * @decision Share the same structural eligibility rules between draft validation and projection.
 * @version 1.0.0
 */
import type { WorkspaceGraphAuthoringNode as Node } from './WorkspaceGraphAuthoringDraft.v1.js';

export function isWorkspaceInstanceSourcePair(model: Node, source: Node | undefined): boolean {
  if (model.pluginId !== 'dvt' || model.role !== 'transform') return false;
  if (!['transform', 'dvt:transform'].includes(model.kind)) return false;
  return isRegisteredTable(source);
}

function isRegisteredTable(source: Node | undefined): boolean {
  if (source?.role !== 'input') return false;
  if (source.definitionId != null || source.sourceDefinitionId != null) return false;
  return (
    ['dvt', 'dvt.warehouse-source'].includes(source.pluginId) &&
    ['source', 'dvt:source'].includes(source.kind)
  );
}

export function hasValidInstanceSource(node: Node, catalog: ReadonlyMap<string, Node>): boolean {
  if (!node.instanceSource) return true;
  return (
    node.definitionId != null &&
    isWorkspaceInstanceSourcePair(node, catalog.get(node.instanceSource.nodeId))
  );
}
