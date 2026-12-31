/**
 * Owned concern: project navigable model identities from a run's retained scoped plan.
 * Why: dbt files and protected draft models retain different authoring authorities.
 * Corner: a step label, table name or current project selection cannot establish identity.
 */
import {
  DBT_FILE_OPERATION_STEP_KINDS,
  type DvtOperationalRunWorkloadV1,
  KNOWN_STEP_KINDS,
  type ExecutionPlan,
  type DbtProjectFilesProvenance,
  type PlanOwnership,
} from '@dvt/contracts';

import type { RunModelSelection } from '../ports/runtime.js';

export function sameScope(scope: PlanOwnership, recorded?: PlanOwnership): boolean {
  return (
    scope.tenantId === recorded?.tenantId &&
    scope.projectId === recorded.projectId &&
    scope.environmentId === recorded.environmentId
  );
}

export function projectDbtRunModels(
  plan: ExecutionPlan,
  provenance: DbtProjectFilesProvenance
): RunModelSelection | undefined {
  const { operation, selectedUniqueIds } = provenance;
  if (operation && operation.command !== 'build') return undefined;
  const modelKind = operation ? DBT_FILE_OPERATION_STEP_KINDS.build : KNOWN_STEP_KINDS.DBT_MODEL;
  const selected = new Set(selectedUniqueIds);
  const modelIds = plan.steps
    .filter((step) => step.kind === modelKind && selected.has(step.stepId))
    .map((step) => step.stepId);
  if (modelIds.length === 0) return undefined;
  if (operation && !modelIds.includes(operation.resourceId)) return undefined;
  return {
    binding: {
      schemaVersion: 'canvas-authoring-authority-binding.v1',
      canvasId: provenance.canvasId,
      authority: { kind: 'dbt-project-files', projectRoot: provenance.projectRoot },
    },
    modelIds,
  };
}

export function projectDraftRunModels(
  workloads: readonly DvtOperationalRunWorkloadV1[] | undefined,
  canvasId: string
): RunModelSelection | undefined {
  if (!workloads || !workloads.every((item) => item.graph.canvasId === canvasId)) return undefined;
  return {
    binding: {
      schemaVersion: 'canvas-authoring-authority-binding.v1',
      canvasId,
      authority: { kind: 'graph-draft' },
    },
    modelIds: workloads.map((item) => item.output.nodeId),
  };
}
