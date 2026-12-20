/**
 * Owned concern: provide deterministic runs-port test-double behavior while
 * preserving the API/Web start-run identity boundary.
 */
import { asIsoUtcString, asNonBlankString, asStepId } from '@dvt/contracts';

import { mockRun } from './fixtures/mockDbtData';
import type {
  IRunsPort,
  RunEventTimelinePage,
  RunSnapshot,
  RunStartReceipt,
  RunSummaryItem,
} from '../app/ports/runs';
import type { SessionContextPort } from '../app/ports/sessionContext';
import type { Run, RunEvent as DbtRunEvent } from '../app/types/dbt';
import type { RunEvent } from '../app/types/engine';

function buildMockRunList(): Run[] {
  const completedRun: Run = {
    ...mockRun,
    runId: 'run_abc123',
    status: 'completed',
    endTime: '2026-02-13T10:36:04Z',
  };

  return [mockRun, completedRun];
}

let mockRunSequence = 0;

function createMockRunId(): ReturnType<typeof asNonBlankString> {
  mockRunSequence += 1;
  return asNonBlankString(`run_mock_${mockRunSequence}`);
}

function mapMockEventType(eventType: DbtRunEvent['type']): RunEvent['eventType'] {
  switch (eventType) {
    case 'NodeStarted':
      return 'StepStarted';
    case 'NodeCompleted':
      return 'StepCompleted';
    case 'NodeFailed':
      return 'StepFailed';
    default:
      return eventType;
  }
}

function runMaterialization(run: Run): RunSnapshot['materialization'] {
  return run.status === 'completed' && run.startTime && run.endTime && run.environment
    ? {
        executor: 'postgres' as const,
        environmentId: run.environment,
        sinkTable: 'analytics.fct_sales',
        rowsWritten: 1284,
        startedAt: run.startTime,
        completedAt: run.endTime,
        durationMs: Math.max(0, Date.parse(run.endTime) - Date.parse(run.startTime)),
      }
    : undefined;
}

function mapDbtRunToSnapshot(run: Run): RunSnapshot {
  const materialization = runMaterialization(run);

  return {
    runId: run.runId,
    planId: run.planId,
    status: run.status,
    controls:
      run.status === 'running'
        ? {
            cancel: { available: true },
            recover: { available: false, reason: 'run_active' },
          }
        : {
            cancel: { available: false, reason: 'run_completed' },
            recover: { available: false, reason: 'run_completed' },
          },
    environment: run.environment,
    gitSha: run.gitSha,
    startedAt: run.startTime,
    completedAt: run.endTime,
    execution:
      run.status === 'running' || materialization
        ? {
            ...(run.status === 'running' ? { activeStepId: 'step_run' } : {}),
            ...(materialization ? { materialization } : {}),
          }
        : undefined,
  };
}

function mapSnapshotToSummary(snapshot: RunSnapshot): RunSummaryItem {
  return {
    runId: snapshot.runId,
    planId: snapshot.planId,
    status: snapshot.status,
    controls: snapshot.controls,
    environment: snapshot.environment,
    gitSha: snapshot.gitSha,
    startedAt: snapshot.startedAt,
    completedAt: snapshot.completedAt,
    durationMs: snapshot.durationMs,
  };
}

function buildMockRunEvents(
  sessionContext: SessionContextPort,
  runId: string
): RunEventTimelinePage {
  const { tenantId, projectId, environmentId } = sessionContext.getWorkspaceScope();
  return {
    events: mockRun.events.map((event, index) => {
      return {
        eventId: event.id,
        eventType: mapMockEventType(event.type),
        runId,
        emittedAt: asIsoUtcString(event.timestamp),
        tenantId: asNonBlankString(tenantId),
        projectId: asNonBlankString(projectId),
        environmentId: asNonBlankString(environmentId),
        planId: mockRun.planId,
        planVersion: '1.0.0',
        engineAttemptId: 1,
        logicalAttemptId: 1,
        idempotencyKey: `${runId}-${event.id}`,
        payloadVersion: 1,
        stepId: asStepId(event.stepId ?? 'step_runtime'),
        payload: event.nodeId
          ? {
              nodeId: event.nodeId,
              originalEventType: event.type,
            }
          : undefined,
        runSeq: index + 1,
        persistedAt: asIsoUtcString(event.timestamp),
      };
    }),
  };
}

function buildRunStartReceipt(runId: string): RunStartReceipt {
  return {
    runId,
    accepted: true,
  };
}

export function createMockSessionContextPort(): SessionContextPort {
  const workspaceScope = {
    tenantId: 'tenant-1',
    projectId: 'project-1',
    environmentId: 'env-1',
    targetAdapter: 'temporal',
  } as const;

  return {
    getWorkspaceScope: () => workspaceScope,
    getWorkspaceScopeSnapshot: () => workspaceScope,
    subscribeWorkspaceScope: () => () => undefined,
    buildRunContext: (runId) => ({
      tenantId: asNonBlankString('tenant-1'),
      projectId: asNonBlankString('project-1'),
      environmentId: asNonBlankString('env-1'),
      targetAdapter: 'temporal',
      runId: asNonBlankString(runId),
    }),
  };
}

export function createMockRunsService(
  sessionContext: SessionContextPort = createMockSessionContextPort()
): IRunsPort {
  return {
    listRunSummaries: async () =>
      buildMockRunList().map(mapDbtRunToSnapshot).map(mapSnapshotToSummary),
    getRunSnapshot: async (runId) => {
      const run = buildMockRunList().find((candidate) => candidate.runId === runId) ?? null;
      return run ? mapDbtRunToSnapshot(run) : null;
    },
    startRun: async (input) => {
      const runId = createMockRunId();
      asNonBlankString(input.workspaceScope.tenantId);
      return buildRunStartReceipt(runId);
    },
    cancelRun: async (runId) => ({
      contractVersion: 'v1',
      runId,
      signalType: 'CANCEL',
      accepted: true,
      disposition: 'requested',
    }),
    recoverRun: async (sourceRunId) => ({
      contractVersion: 'v1',
      sourceRunId,
      recoveryRunId: createMockRunId(),
      accepted: true,
    }),
    readDbtTestFailureSample: async () => {
      throw new Error('No dbt sample in this fixture');
    },
    readDbtStepEvidence: async () => {
      throw new Error('No dbt evidence in this fixture');
    },
    listRunEvents: async (runId) => buildMockRunEvents(sessionContext, runId),
  };
}
