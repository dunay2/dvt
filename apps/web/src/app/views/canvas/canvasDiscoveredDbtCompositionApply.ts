/** Revalidate the authorized file catalogue before registering discovered producer definitions. */
import {
  hasSameDbtModelFieldDeclarations,
  readWorkspaceDbtModelReference,
  type DbtProjectGraphProjection,
} from '@dvt/contracts';
import { hasSameConnectionRef } from '@dvt/postgres-projection';
import type {
  CanvasDbtModelDiscovery,
  CanvasDbtModelPublication,
} from './canvasDbtModelCompositionDiscovery';
import type { CanvasRelationalTreeAuthoringContract } from './canvasRelationalTreeWorkbench.types';
import type {
  CanvasInspectorNodeDraft,
  CanvasInspectorNodeDraftInputChanges,
  CanvasInspectorNodeDraftApplyResult,
} from './canvasInspectorAuthoring.types';

function sameDiscoveryRevision(
  discovery: CanvasDbtModelDiscovery,
  current: DbtProjectGraphProjection
): boolean {
  if (current.freshness !== 'fresh' || !current.capabilities.canPreview) return false;
  const authority = current.authorityBinding.authority;
  if (authority.kind !== 'dbt-project-files' || authority.projectRoot !== discovery.projectRoot)
    return false;
  return (
    current.projectRevision.contentSetSha256 === discovery.projectRevisionSha256 &&
    current.analysisSha256 === discovery.analysisSha256
  );
}

function sameDiscoveryOutput(
  discovery: CanvasDbtModelDiscovery,
  current: DbtProjectGraphProjection
): boolean {
  const reference = readWorkspaceDbtModelReference(discovery.definition);
  if (current.authorityBinding.canvasId !== reference?.canvasId) return false;
  const model = current.nodes.find(
    (node) => node.uniqueId === reference.uniqueId && node.resourceType === 'model'
  );
  const connection = current.executionTarget?.connectionRef;
  if (model == null || connection == null) return false;
  if (!hasSameConnectionRef(connection, reference.connectionRef)) return false;
  return hasSameDbtModelFieldDeclarations(reference.fields, model.columns);
}

async function applyDiscoveredModels(
  authoring: CanvasRelationalTreeAuthoringContract,
  refresh: CanvasDbtModelPublication['refresh'] | undefined,
  nodeId: string,
  draft: CanvasInspectorNodeDraft,
  changes: CanvasInspectorNodeDraftInputChanges,
  discoveries: readonly CanvasDbtModelDiscovery[]
): Promise<CanvasInspectorNodeDraftApplyResult> {
  const signal = changes.signal;
  if (signal == null) return { outcome: 'rejected', reason: 'node_unavailable' };
  signal.throwIfAborted();
  if (!authoring.canEditNode || refresh == null)
    return { outcome: 'rejected', reason: 'node_unavailable' };
  const current = await refresh();
  signal.throwIfAborted();
  if (current == null) return { outcome: 'rejected', reason: 'invalid_draft' };
  const matches = discoveries.every(
    (discovery) =>
      sameDiscoveryRevision(discovery, current) && sameDiscoveryOutput(discovery, current)
  );
  return matches
    ? authoring.onApplyNodeDraft(nodeId, draft, changes)
    : { outcome: 'rejected', reason: 'invalid_draft' };
}

export function guardDiscoveredDbtCompositionApply(
  authoring: CanvasRelationalTreeAuthoringContract | undefined,
  refresh: CanvasDbtModelPublication['refresh'] | undefined
): CanvasRelationalTreeAuthoringContract | undefined {
  if (authoring == null) return undefined;
  return {
    ...authoring,
    onApplyNodeDraft(nodeId, draft, changes) {
      const discoveries =
        changes?.modelCopies?.flatMap(({ copy }) =>
          'definition' in copy && copy.discovery != null ? [copy.discovery] : []
        ) ?? [];
      if (discoveries.length === 0) return authoring.onApplyNodeDraft(nodeId, draft, changes);
      return applyDiscoveredModels(authoring, refresh, nodeId, draft, changes!, discoveries);
    },
  };
}
