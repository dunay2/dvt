/** Owned concern: assemble evidence for an authorized snapshot from one retained plan and attempt. */
import {
  MaterializationEvidenceSchema,
  type CanonicalRunStatus,
  TransformationExecutorSchema,
  type EventEnvelope,
  type PlanRecord,
  type WorkflowSnapshot,
  type TransformationExecutor,
} from '@dvt/contracts';

import type { GetRunStatusResult } from '../ports/runtime.js';

import { projectDvtPostgresPlanSummary } from './postgres/projectDvtPostgresPlanSummary.js';
import { deriveDiagnostics } from './runDiagnostics.js';
import { deriveDvtPostgresPublicationEvidence } from './runDvtPostgresPublicationEvidence.js';
import { readCurrentAttempt, readNonBlankString } from './runEvidenceFields.js';
import { projectRunPlanEvidence } from './runPlanProvenance.js';

export type RunReadEvidenceModel = Pick<
  GetRunStatusResult,
  | 'modelSelection'
  | 'planSummary'
  | 'executor'
  | 'currentStepId'
  | 'failedStepId'
  | 'errorReason'
  | 'provenance'
  | 'materialization'
  | 'publication'
  | 'diagnostics'
>;

type RunReadEvidenceDraft = {
  readonly [Key in keyof RunReadEvidenceModel]?: RunReadEvidenceModel[Key] | undefined;
};

/** Keep absent evidence absent while type-checking every projected field. */
function projectDefinedRunEvidence(fields: RunReadEvidenceDraft): RunReadEvidenceModel {
  const evidence: RunReadEvidenceModel = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) Object.assign(evidence, { [key]: value });
  }
  return evidence;
}

export function deriveRunReadEvidenceModel(args: {
  snapshot: Pick<
    CanonicalRunStatus,
    'runId' | 'status' | 'execution' | 'startedAt' | 'completedAt'
  >;
  workflowSnapshot: WorkflowSnapshot | null;
  events?: ReadonlyArray<EventEnvelope>;
  planRecord?: PlanRecord;
  planId?: string;
  runtimeAdapter?: string;
}): RunReadEvidenceModel {
  const { currentAttemptEvents, attemptId } = readCurrentAttempt(args.events ?? []);
  const { plan, modelSelection, provenance } = projectRunPlanEvidence(args.planRecord);
  const planExtra = plan?.observability?.extra;
  const executor = deriveExecutor(currentAttemptEvents, args.snapshot.execution, planExtra);
  const currentStepId = deriveCurrentStepId(
    args.snapshot.status,
    args.workflowSnapshot,
    currentAttemptEvents
  );
  const failedStepId = deriveFailedStepId(
    args.snapshot.status,
    args.workflowSnapshot,
    currentAttemptEvents,
    args.snapshot.execution
  );
  const errorReason =
    args.snapshot.status === 'FAILED'
      ? deriveErrorReason(currentAttemptEvents, args.snapshot.execution)
      : undefined;
  const materialization = deriveMaterialization(
    args.snapshot.status,
    currentAttemptEvents,
    args.snapshot.execution
  );
  const publication = deriveDvtPostgresPublicationEvidence(
    args.snapshot.status,
    currentAttemptEvents
  );
  const diagnostics = deriveDiagnostics({
    attemptId,
    snapshot: args.snapshot,
    currentAttemptEvents,
    planId: args.planId,
    planRecord: args.planRecord,
    runtimeAdapter: args.runtimeAdapter,
    executor,
    currentStepId,
    failedStepId,
    errorReason,
    materialization,
  });

  return projectDefinedRunEvidence({
    modelSelection,
    planSummary: plan === undefined ? undefined : projectDvtPostgresPlanSummary(plan),
    executor,
    currentStepId,
    failedStepId,
    errorReason,
    provenance,
    materialization,
    publication,
    diagnostics,
  });
}

function deriveExecutor(
  events: ReadonlyArray<EventEnvelope>,
  snapshotExecution: CanonicalRunStatus['execution'],
  planExtra?: Record<string, unknown>
): TransformationExecutor | undefined {
  if (snapshotExecution?.materialization) {
    return snapshotExecution.materialization.executor;
  }

  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]!;
    if (!isRecord(event.payload)) {
      continue;
    }

    const fromResultEvidence = parseMaterialization(event.payload['resultEvidence'])?.executor;
    if (fromResultEvidence !== undefined) {
      return fromResultEvidence;
    }

    const fromExecutor = parseExecutor(event.payload['executor']);
    if (fromExecutor !== undefined) {
      return fromExecutor;
    }
  }

  if (!planExtra) {
    return undefined;
  }

  const runtimeBinding = planExtra['transformationFlowRuntime'];
  if (!isRecord(runtimeBinding)) {
    return undefined;
  }

  return parseExecutor(runtimeBinding['executor']);
}

function deriveCurrentStepId(
  status: CanonicalRunStatus['status'],
  workflowSnapshot: WorkflowSnapshot | null,
  events: ReadonlyArray<EventEnvelope>
): string | undefined {
  if (status !== 'RUNNING' && status !== 'PAUSED') {
    return undefined;
  }

  const fromSnapshot = deriveRunningStepFromSnapshot(workflowSnapshot);
  if (fromSnapshot !== undefined) {
    return fromSnapshot;
  }

  const terminalSteps = new Set<string>();
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]!;
    if (!event.stepId) {
      continue;
    }

    if (
      event.eventType === 'StepCompleted' ||
      event.eventType === 'StepFailed' ||
      event.eventType === 'StepSkipped'
    ) {
      terminalSteps.add(event.stepId);
      continue;
    }

    if (event.eventType === 'StepStarted' && !terminalSteps.has(event.stepId)) {
      return event.stepId;
    }
  }

  return undefined;
}

function deriveFailedStepId(
  status: CanonicalRunStatus['status'],
  workflowSnapshot: WorkflowSnapshot | null,
  events: ReadonlyArray<EventEnvelope>,
  snapshotExecution: CanonicalRunStatus['execution']
): string | undefined {
  if (status !== 'FAILED') {
    return undefined;
  }

  const fromExecution = readNonBlankString(snapshotExecution?.failure?.stepId);
  if (fromExecution !== undefined) {
    return fromExecution;
  }

  const fromSnapshot = deriveFailedStepFromSnapshot(workflowSnapshot);
  if (fromSnapshot !== undefined) {
    return fromSnapshot;
  }

  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]!;
    if (event.eventType === 'StepFailed' && typeof event.stepId === 'string') {
      return event.stepId;
    }
  }

  return undefined;
}

function deriveErrorReason(
  events: ReadonlyArray<EventEnvelope>,
  snapshotExecution: CanonicalRunStatus['execution']
): string | undefined {
  const failure = snapshotExecution?.failure;
  if (failure) {
    const reason = readNonBlankString(failure.reason);
    if (reason !== undefined) {
      return reason;
    }

    const message = readNonBlankString(failure.message);
    if (message !== undefined) {
      return message;
    }
  }

  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]!;
    if (event.eventType !== 'StepFailed' || !isRecord(event.payload)) {
      continue;
    }

    const reason = readNonBlankString(event.payload['reason']);
    if (reason !== undefined) {
      return reason;
    }

    const message = readNonBlankString(event.payload['message']);
    if (message !== undefined) {
      return message;
    }
  }

  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]!;
    if (event.eventType !== 'RunFailed' || !isRecord(event.payload)) {
      continue;
    }

    const reason = readNonBlankString(event.payload['reason']);
    if (reason !== undefined) {
      return reason;
    }

    const message = readNonBlankString(event.payload['message']);
    if (message !== undefined) {
      return message;
    }
  }

  return undefined;
}

function deriveMaterialization(
  status: CanonicalRunStatus['status'],
  events: ReadonlyArray<EventEnvelope>,
  snapshotExecution: CanonicalRunStatus['execution']
) {
  if (status !== 'COMPLETED') {
    return undefined;
  }

  if (snapshotExecution?.materialization) {
    return snapshotExecution.materialization;
  }

  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]!;
    if (!isRecord(event.payload)) {
      continue;
    }

    const resultEvidence = parseMaterialization(event.payload['resultEvidence']);
    if (resultEvidence !== undefined) {
      return resultEvidence;
    }
  }

  return undefined;
}

function deriveRunningStepFromSnapshot(
  workflowSnapshot: WorkflowSnapshot | null
): string | undefined {
  return deriveStepFromSnapshot(workflowSnapshot, 'RUNNING', 'startedAt');
}

function deriveFailedStepFromSnapshot(
  workflowSnapshot: WorkflowSnapshot | null
): string | undefined {
  return deriveStepFromSnapshot(workflowSnapshot, 'FAILED', 'completedAt');
}

function deriveStepFromSnapshot(
  workflowSnapshot: WorkflowSnapshot | null,
  status: 'RUNNING' | 'FAILED',
  timestamp: 'startedAt' | 'completedAt'
): string | undefined {
  if (!workflowSnapshot) {
    return undefined;
  }
  let candidateStepId: string | undefined;
  let candidateTimestamp = '';
  for (const [stepId, step] of Object.entries(workflowSnapshot.steps)) {
    if (step.status !== status) {
      continue;
    }
    const stepTimestamp = step[timestamp] ?? '';
    if (candidateStepId === undefined || stepTimestamp > candidateTimestamp) {
      candidateStepId = stepId;
      candidateTimestamp = stepTimestamp;
    }
  }
  return candidateStepId;
}

function parseExecutor(value: unknown): TransformationExecutor | undefined {
  const parsed = TransformationExecutorSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

function parseMaterialization(value: unknown) {
  const parsed = MaterializationEvidenceSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
