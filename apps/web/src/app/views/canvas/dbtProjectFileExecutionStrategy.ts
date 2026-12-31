/**
 * Owned concern: derive file-authoritative dbt execution input from its projection.
 * @baseline ADR-0060: dbt files own execution semantics; Canvas renders their projection.
 * @decision Keep provider execution metadata separate from shared Canvas presentation kinds.
 * @consequence The planner graph matches server authority without reviving legacy Model cards.
 * @version 1.0.0
 */
import type {
  DbtProjectFilesProvenance,
  DbtFileOperation,
  DbtProjectGraphProjection,
  GenericGraphSourceV1,
} from '@dvt/contracts';
import {
  eligibleDbtFileNodes,
  findDbtPythonBlocker,
  postgresDbtPythonBlockers,
  projectDbtFileExecutionGraph,
  parseExecutionSelection,
  PlanPreviewProvenanceSchema,
} from '@dvt/contracts';

import type { CanvasExecutionStrategy } from '../../plugins/canvasExecutionStrategyContracts';
import type { PlanPreviewProvenanceViewModel } from '../../types/plans';
import type { CanvasExecutionSelectionIntent } from '../../types/canvasExecutionSelection';
import {
  buildDbtExecutionIntentDraftSignature,
  resolveDbtExecutionScope,
} from './dbtExecutionScopePolicy';

export type DbtProjectFileExecutionStrategy = Extract<
  CanvasExecutionStrategy,
  { kind: 'dbt_project_file_preview' }
>;

export function buildDbtProjectFileExecutionStrategy(
  projection: DbtProjectGraphProjection,
  operation?: DbtFileOperation
): CanvasExecutionStrategy {
  const dbtVersion = projection.projectRevision.dbtVersion;
  if (projection.freshness !== 'fresh' || !projection.capabilities.canPreview)
    return { kind: 'not_executable' };
  if (dbtVersion == null || projection.executionTarget == null) {
    return { kind: 'not_executable' };
  }

  const plannerGraphSource = projectDbtFileExecutionGraph(projection, operation);
  if (plannerGraphSource.nodes.length === 0) {
    return { kind: 'not_executable' };
  }

  const pythonBlockers = postgresDbtPythonBlockers(projection);
  return {
    kind: 'dbt_project_file_preview',
    ...(pythonBlockers.size ? { pythonBlockers } : {}),
    previewProfile: 'planner-generic-v1',
    sourceFamily: 'dbt',
    canvasId: projection.authorityBinding.canvasId,
    projectRoot: projection.projectRevision.projectRoot,
    contentSetSha256: projection.projectRevision.contentSetSha256,
    analysisSha256: projection.analysisSha256,
    dbtVersion,
    plannerGraphSource,
    ...(operation ? { operation } : {}),
    executionTarget: projection.executionTarget,
  };
}

export function buildDbtProjectFilePlannerProjection(
  args: Readonly<{
    strategy: DbtProjectFileExecutionStrategy;
    selectionIntent: CanvasExecutionSelectionIntent;
    workspaceNodeIds: readonly string[];
  }>
) {
  const { strategy, selectionIntent, workspaceNodeIds } = args;
  const eligible = eligibleDbtFileNodes(strategy.plannerGraphSource, selectionIntent.nodeIds);
  const workspaceNodeIdSet = new Set(workspaceNodeIds);
  const executionScope = resolveDbtExecutionScope({
    selectionIntent,
    workspaceNodeIds,
    executableNodeIds: eligible
      .map((node) => node.nodeId)
      .filter((nodeId) => workspaceNodeIdSet.has(nodeId)),
    dependencyIdsByNodeId: new Map(eligible.map((node) => [node.nodeId, node.dependsOn])),
  });
  if (!executionScope.ok) return executionScope;
  if (executionScope.nodeIds.length === 0)
    return {
      ok: false as const,
      cause: 'no_executable_workspace_resources' as const,
      invalidNodeIds: [],
    };
  const resourceId = findDbtPythonBlocker(strategy.pythonBlockers, executionScope.nodeIds);
  if (resourceId !== undefined) {
    return { ok: false as const, cause: 'dbt_python_unsupported' as const, resourceId };
  }
  const scopedIds = new Set(executionScope.nodeIds);

  const graphSource: GenericGraphSourceV1 = {
    ...strategy.plannerGraphSource,
    nodes: eligible.filter((node) => scopedIds.has(node.nodeId)),
  };
  const selection = parseExecutionSelection({
    mode: 'explicit',
    nodeIds: graphSource.nodes.map((node) => node.nodeId),
  });

  return {
    ok: true as const,
    selectionMode: executionScope.selectionMode,
    requestedRootNodeIds: executionScope.requestedRootNodeIds,
    derivedDependencyNodeIds: executionScope.derivedDependencyNodeIds,
    graphSource,
    selection,
    draftSignature: buildDbtExecutionIntentDraftSignature({
      graphSource,
      selection,
      selectionMode: executionScope.selectionMode,
      requestedRootNodeIds: executionScope.requestedRootNodeIds,
      workspaceArtifacts: null,
    }),
  };
}

export function buildDbtProjectFilePreviewProvenance(
  strategy: DbtProjectFileExecutionStrategy,
  selectedUniqueIds: readonly string[]
): DbtProjectFilesProvenance {
  const provenance = PlanPreviewProvenanceSchema.parse({
    kind: 'dbt-project-files',
    canvasId: strategy.canvasId,
    projectRoot: strategy.projectRoot,
    contentSetSha256: strategy.contentSetSha256,
    analysisSha256: strategy.analysisSha256,
    dbtVersion: strategy.dbtVersion,
    selectedUniqueIds: [...new Set(selectedUniqueIds)].sort((left, right) =>
      left.localeCompare(right)
    ),
    ...(strategy.operation ? { operation: strategy.operation } : {}),
    executionTarget: strategy.executionTarget,
  });
  if (provenance.kind !== 'dbt-project-files') {
    throw new Error('Expected dbt-project-files preview provenance.');
  }
  return provenance;
}

export function buildDbtProjectFileExecutionDraftSignature(
  strategy: DbtProjectFileExecutionStrategy,
  plannerDraftSignature: string
): string {
  return JSON.stringify({
    plannerDraftSignature,
    canvasId: strategy.canvasId,
    projectRoot: strategy.projectRoot,
    contentSetSha256: strategy.contentSetSha256,
    analysisSha256: strategy.analysisSha256,
    dbtVersion: strategy.dbtVersion,
    ...(strategy.operation ? { operation: strategy.operation } : {}),
    executionTarget: strategy.executionTarget,
  });
}

export function isDbtProjectFilePreviewProvenanceCurrent(
  strategy: DbtProjectFileExecutionStrategy,
  selectedUniqueIds: readonly string[],
  provenance: PlanPreviewProvenanceViewModel | undefined
): boolean {
  if (provenance?.kind !== 'dbt-project-files') {
    return false;
  }

  return (
    JSON.stringify(provenance) ===
    JSON.stringify(buildDbtProjectFilePreviewProvenance(strategy, selectedUniqueIds))
  );
}
