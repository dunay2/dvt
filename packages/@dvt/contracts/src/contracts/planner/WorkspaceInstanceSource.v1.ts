/**
 * Owned concern: Structural eligibility is shared by persisted references and the PostgreSQL projector.
 * @baseline ADR-0035: Resolve source overrides within the versioned workspace graph draft.
 * @decision Share the same structural eligibility rules between draft validation and projection.
 * @version 1.0.0
 */
import type { WorkspaceGraphAuthoringNode as Node } from './WorkspaceGraphAuthoringDraft.v1.js';

/** Legacy sources store only the table name. An explicit invalid identifier must fail validation. */
export function workspaceSourceTableIdentifier(source: Node): string | undefined {
  const { tableIdentifier = source.metadata?.['tableName'] } = source.metadata ?? {};
  return typeof tableIdentifier === 'string' && tableIdentifier.length > 0
    ? tableIdentifier
    : undefined;
}

/** Canvas and SQL worksheets persist the same native model with local or qualified kinds. */
export function isWorkspaceNativeModel(model: Node): boolean {
  if (model.pluginId !== 'dvt' || model.role !== 'transform') return false;
  return model.kind === 'transform' || model.kind === 'dvt:transform';
}

export function isWorkspaceInstanceSourcePair(model: Node, source: Node | undefined): boolean {
  return isWorkspaceNativeModel(model) && isRegisteredTable(source);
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
