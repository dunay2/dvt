/**
 * Owned concern: derive caller-owned start-run selection as canonical
 * execution selection from Canvas plan and workspace state without authoring
 * runtime execution identity.
 */
import type { ExecutionSelection } from '@dvt/contracts';
import { KNOWN_STEP_KINDS, parseExecutionSelection } from '@dvt/contracts';

import type { PlanViewModel } from '../../types/plans';

export function collectPreviewSelection(
  selectedNodeIds: readonly string[],
  workspaceNodeIds: readonly string[]
): ExecutionSelection {
  const nodeIds = (selectedNodeIds.length > 0 ? selectedNodeIds : workspaceNodeIds).slice();

  return parseExecutionSelection({
    mode: 'explicit',
    nodeIds,
  });
}

export function collectPlanSelection(plan: PlanViewModel): ExecutionSelection {
  const selectedNodeIds = new Set<string>();

  for (const step of plan.steps) {
    for (const nodeId of step.nodes) {
      selectedNodeIds.add(nodeId);
    }
  }

  return parseExecutionSelection({
    mode: 'explicit',
    nodeIds: [...selectedNodeIds],
  });
}

function isFlowStep(step: PlanViewModel['steps'][number]): boolean {
  if (step.type !== KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD) return false;
  return step.nodes.length === 1 && step.nodes[0] === step.id;
}

/** One authorized PostgreSQL step per root. Selection never includes source dependencies. */
export function matchesFlowPlan(
  plan: PlanViewModel,
  canvasId: string,
  rootIds: readonly string[],
  maxParallel: number
): boolean {
  if (!belongsToFlow(plan, canvasId)) return false;
  const expected = new Set(rootIds);
  if (!expected.size || expected.size !== rootIds.length) return false;
  if (plan.steps.length !== expected.size) return false;
  return plan.steps.every(
    (step) =>
      isFlowStep(step) && step.policies.concurrency === maxParallel && expected.delete(step.id)
  );
}
function belongsToFlow(plan: PlanViewModel, canvasId: string): boolean {
  const owner = plan.preview?.provenance;
  return owner?.kind === 'dvt-protected-workspace-graph' && owner.canvasId === canvasId;
}
