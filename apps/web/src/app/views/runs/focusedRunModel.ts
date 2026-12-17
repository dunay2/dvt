/** Owned concern: restore the selected execution from its snapshot and matching plan. */
import type { RunWorkspaceViewModel } from '../../services/runs/runWorkspaceModel';
import type { ExecutionStep, NodeStatus, Run } from '../../types/dbt';
import type { PlanViewModel } from '../../types/plans';

function toExecutionStepType(type: string): ExecutionStep['type'] {
  switch (type) {
    case 'DBT_COMPILE':
    case 'DBT_RUN':
    case 'DBT_TEST':
    case 'CUSTOM_PLUGIN_STEP':
      return type;
    default:
      return 'CUSTOM_PLUGIN_STEP';
  }
}

function stepStatus(eventType: string): NodeStatus | undefined {
  switch (eventType) {
    case 'StepStarted':
      return 'running';
    case 'StepCompleted':
      return 'success';
    case 'StepFailed':
      return 'failed';
    case 'StepSkipped':
      return 'skipped';
    default:
      return undefined;
  }
}

function latestStepStatuses(workspace: RunWorkspaceViewModel) {
  const states = new Map<string, { runSeq: number; status: NodeStatus }>();
  for (const { stepId, eventType, runSeq } of workspace.timeline.events) {
    if (stepId == null) continue;
    const status = stepStatus(eventType);
    if (!status) continue;
    const previous = states.get(stepId);
    if (previous && previous.runSeq >= runSeq) continue;
    states.set(stepId, { runSeq, status });
  }
  return states;
}

function snapshotStatus(
  snapshot: RunWorkspaceViewModel['snapshot'],
  stepId: string
): NodeStatus | undefined {
  if (snapshot.failedStepId === stepId) return 'failed';
  return snapshot.status === 'completed' ? 'success' : undefined;
}

function restoreCurrentPlanSteps(
  workspace: RunWorkspaceViewModel,
  currentPlan: PlanViewModel | null
): ExecutionStep[] | null {
  const { snapshot } = workspace;
  if (!currentPlan || snapshot.planId !== currentPlan.planId) return null;
  if (snapshot.planVersion != null && snapshot.planVersion !== currentPlan.planVersion) return null;
  const states = latestStepStatuses(workspace);
  return currentPlan.steps.map((step) => ({
    id: step.id,
    type: toExecutionStepType(step.type),
    name: step.name,
    nodes: [...step.nodes],
    policies: { ...step.policies },
    status: states.get(step.id)?.status ?? snapshotStatus(snapshot, step.id),
  }));
}

export function toFocusedRunModel(
  workspace: RunWorkspaceViewModel,
  currentPlan: PlanViewModel | null
): Run | null {
  const { snapshot } = workspace;
  if (!snapshot.planId || !snapshot.environment) {
    return null;
  }

  const restoredSteps = restoreCurrentPlanSteps(workspace, currentPlan);

  const focusedRun: Run = {
    runId: snapshot.runId,
    planId: snapshot.planId,
    status: snapshot.status,
    environment: snapshot.environment,
    gitSha: snapshot.gitSha,
    startTime: snapshot.startedAt,
    endTime: snapshot.completedAt,
    duration: snapshot.durationMs === undefined ? undefined : snapshot.durationMs / 1000,
    events: [],
    steps: restoredSteps ?? [],
  };

  return restoredSteps == null
    ? ({ ...focusedRun, runtimeDetail: { level: 'snapshot' } } as Run)
    : focusedRun;
}
