/** Owned concern: assemble safe trace and log pointers for the selected logical attempt. */
import type {
  CanonicalRunStatus,
  EventEnvelope,
  MaterializationEvidence,
  PlanRecord,
  TransformationExecutor,
} from '@dvt/contracts';

import type { RunDiagnostics } from '../ports/runtime.js';

import { deriveLatestEventString, readNonBlankString } from './runEvidenceFields.js';

type DiagnosticInput = Readonly<{
  snapshot: Pick<
    CanonicalRunStatus,
    'runId' | 'status' | 'execution' | 'startedAt' | 'completedAt'
  >;
  currentAttemptEvents: ReadonlyArray<EventEnvelope>;
  attemptId: string | undefined;
  planId: string | undefined;
  planRecord: PlanRecord | undefined;
  runtimeAdapter: string | undefined;
  executor: TransformationExecutor | undefined;
  currentStepId: string | undefined;
  failedStepId: string | undefined;
  errorReason: string | undefined;
  materialization: MaterializationEvidence | undefined;
}>;

function diagnosticStep(args: DiagnosticInput): string | undefined {
  return (
    args.failedStepId ??
    args.currentStepId ??
    readNonBlankString(args.snapshot.execution?.failure?.stepId) ??
    readNonBlankString(args.snapshot.execution?.activeStepId) ??
    deriveLatestEventString(args.currentAttemptEvents, 'stepId')
  );
}

type DiagnosticContext = Omit<RunDiagnostics, 'durationMs' | 'pointers' | 'errorCode'>;

function diagnosticContext(args: DiagnosticInput, runId: string): DiagnosticContext {
  const planId =
    readNonBlankString(args.planId) ??
    readNonBlankString(args.planRecord?.planId) ??
    deriveLatestEventString(args.currentAttemptEvents, 'planId');
  const planSha = readNonBlankString(args.planRecord?.canonicalHash);
  const stepId = diagnosticStep(args);
  const { attemptId } = args;
  const adapter = readNonBlankString(args.runtimeAdapter) ?? args.executor;
  return {
    runId,
    ...(planId === undefined ? {} : { planId }),
    ...(planSha === undefined ? {} : { planSha }),
    ...(stepId === undefined ? {} : { stepId }),
    ...(attemptId === undefined ? {} : { attemptId }),
    ...(adapter === undefined ? {} : { adapter }),
    status: args.snapshot.status,
  };
}

export function deriveDiagnostics(args: DiagnosticInput): RunDiagnostics | undefined {
  const runId = readNonBlankString(args.snapshot.runId);
  if (runId === undefined) {
    return undefined;
  }
  const context = diagnosticContext(args, runId);
  const durationMs =
    deriveDurationMs(args.snapshot.startedAt, args.snapshot.completedAt) ??
    args.materialization?.durationMs;
  const errorCode = args.snapshot.status === 'FAILED' ? args.errorReason : undefined;
  return {
    ...context,
    ...(durationMs === undefined ? {} : { durationMs }),
    ...(errorCode === undefined ? {} : { errorCode }),
    pointers: [
      {
        kind: 'trace',
        label: 'Trace query',
        value: formatDiagnosticPointer('trace', context),
      },
      {
        kind: 'log',
        label: 'Log query',
        value: formatDiagnosticPointer('logs', context),
      },
    ],
  };
}

function deriveDurationMs(startedAt: string | undefined, completedAt: string | undefined) {
  const startedEpoch = startedAt ? Date.parse(startedAt) : NaN;
  const completedEpoch = completedAt ? Date.parse(completedAt) : NaN;
  if (!Number.isFinite(startedEpoch) || !Number.isFinite(completedEpoch)) {
    return undefined;
  }

  const durationMs = completedEpoch - startedEpoch;
  return durationMs >= 0 ? durationMs : undefined;
}

function formatDiagnosticPointer(
  prefix: 'trace' | 'logs',
  fields: Readonly<Record<string, string | undefined>>
): string {
  const pairs = Object.entries(fields)
    .filter((entry): entry is [string, string] => entry[1] !== undefined)
    .map(([key, value]) => `${key}=${value}`);
  return `${prefix} ${pairs.join(' ')}`;
}
