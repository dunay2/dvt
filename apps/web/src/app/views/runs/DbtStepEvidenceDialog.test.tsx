// @vitest-environment jsdom
/** Owned concern: prove one scoped and deliberate read per opened native diagnostic. */
import {
  DBT_DIAGNOSTIC_KIND,
  RunEventRecordSchema,
  type DbtStepEvidence,
  type EventEnvelope,
} from '@dvt/contracts';
import { fireEvent, screen } from '@testing-library/dom';
import { act } from 'react';
import { expect, it, vi, afterEach } from 'vitest';

import { createAppServicesTestOverrides } from '../../../testing/appServicesTestDoubles';
import { createMockSessionContextPort } from '../../../testing/runsPortDoubles';
import { withTestQueryClient, waitForReactQuery } from '../../../testing/reactQueryHarness';
import { AppServicesProvider } from '../../services/AppServicesContext';
import { createRunsService } from '../../services/runs/runsService';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { RunEventTimelineTable } from './RunEventTimelineTable';

const query = { runId: 'run-1', runSeq: 4 };
const sha256 = 'd'.repeat(64);
const at = '2026-12-20T13:42:00.000Z';
const scope = {
  tenantId: 'tenant-1',
  projectId: 'project-1',
  environmentId: 'env-1',
  runId: query.runId,
  stepId: 'test.qa.one',
  planId: 'p1',
  planVersion: '1',
  logicalAttemptId: 2,
};
const artifactRef = {
  artifactKind: DBT_DIAGNOSTIC_KIND,
  sha256,
  sizeBytes: 3072,
  storageUri: 'cas:sha256:' + sha256,
  encoding: 'utf-8',
};
const diagnostic = { status: 'available', artifactRef, activityAttempt: 3 };
const event = RunEventRecordSchema.parse({
  ...scope,
  eventType: 'StepFailed',
  eventId: 'evt-1',
  runSeq: 4,
  emittedAt: at,
  persistedAt: at,
  engineAttemptId: 1,
  idempotencyKey: 'step-result',
  payloadVersion: 1,
  payload: { reason: 'DBT_TEST_ASSERTION_FAILED', diagnostic },
}) as EventEnvelope;
const evidence: DbtStepEvidence = {
  schemaVersion: DBT_DIAGNOSTIC_KIND,
  ...scope,
  planSha256: 'c'.repeat(64),
  activityAttempt: 3,
  command: 'test',
  outcome: 'FAILED',
  startedAt: at,
  finishedAt: '2026-12-20T13:42:00.202Z',
  observations: {
    events: [{ at, code: 'Q007', level: 'warn', name: 'LogTestResult' }],
    result: { status: 'fail', failures: 2, durationMs: 202, rowsAffected: 0 },
    malformed: 0,
    truncated: true,
  },
};

const sessionContext = createMockSessionContextPort();
const getJson = vi.fn();
const runsService = createRunsService(
  { baseUrl: '', getJson, postJson: vi.fn(), requestRaw: vi.fn() },
  { sessionContext }
);
let mounted: Awaited<ReturnType<typeof withTestQueryClient>> | undefined;
afterEach(async () => {
  await mounted?.cleanup();
  mounted = undefined;
  vi.restoreAllMocks();
  getJson.mockReset();
  useApplicationLanguageStore.setState({ language: 'en' });
});

async function renderTimeline(selected = event): Promise<void> {
  mounted = await withTestQueryClient(
    <AppServicesProvider
      overrides={{ ...createAppServicesTestOverrides(), runsService, sessionContext }}
    >
      <RunEventTimelineTable events={[selected]} />
    </AppServicesProvider>
  );
}

it.each([
  ['en', 'View dbt diagnostics', 'Failures'],
  ['es', 'Ver diagnóstico de dbt', 'Fallos'],
] as const)(
  'opens a specific event on demand and returns focus in %s',
  async (language, action, label) => {
    useApplicationLanguageStore.setState({ language });
    getJson.mockResolvedValue(evidence);
    await renderTimeline();
    expect(getJson).not.toHaveBeenCalled();
    const trigger = screen.getByRole('button', { name: action });
    trigger.focus();
    await act(async () => {
      trigger.click();
    });
    await waitForReactQuery(
      () => screen.queryByRole('dialog')?.textContent?.includes(label) === true
    );
    expect(getJson).toHaveBeenCalledExactlyOnceWith(
      '/runs/run-1/events/4/dbt-evidence?tenantId=tenant-1&projectId=project-1&environmentId=env-1'
    );
    const detail = screen.getByRole('dialog').textContent;
    for (const value of [
      'dbt test',
      'Q007',
      'LogTestResult',
      'test.qa.one',
      evidence.planSha256,
      sha256,
      evidence.startedAt,
      evidence.finishedAt,
      evidence.outcome,
    ])
      expect(detail).toContain(value);
    expect(detail).not.toContain('cas:');
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    await waitForReactQuery(() => document.activeElement === trigger);
    expect(screen.queryByRole('dialog')).toBeNull();
  }
);
it('does not request unlinked or unavailable evidence', async () => {
  await renderTimeline({ ...event, payload: { diagnostic: { status: 'unavailable' } } });
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByText('dbt diagnostics unavailable')).toBeTruthy();
  expect(getJson).not.toHaveBeenCalled();
});
it.each([{ activityAttempt: 1 }, { planId: 'wrong' }, { credentials: 'secret' }])(
  'discards a mismatched native result %j',
  async (change) => {
    getJson.mockResolvedValue({ ...evidence, ...change });
    await renderTimeline();
    await act(async () => {
      screen.getByRole('button').click();
    });
    await waitForReactQuery(
      () => screen.queryByRole('alert')?.textContent === 'dbt diagnostics unavailable'
    );
    expect(screen.getByRole('dialog').textContent).not.toContain('secret');
  }
);
it('does not read stale scope and refuses a late response from a previous workspace', async () => {
  const active = sessionContext.getWorkspaceScope();
  const read = vi.spyOn(sessionContext, 'getWorkspaceScope');
  read.mockReturnValue({ ...active, projectId: 'another' });
  await expect(runsService.readDbtStepEvidence(event)).rejects.toThrow();
  expect(getJson).not.toHaveBeenCalled();
  read.mockReturnValue(active);
  getJson.mockImplementation(async () => {
    read.mockReturnValue({ ...active, environmentId: 'prod' });
    return evidence;
  });
  await expect(runsService.readDbtStepEvidence(event)).rejects.toThrow();
  expect(getJson).toHaveBeenCalledTimes(1);
});
const invocationId = '2d8e929a-1283-4f20-a2a8-07ee765b1bec';
const sample = {
  invocationId,
  columns: ['order_id', 'amount'],
  rows: [
    ['2', '-100.00000000001'],
    ['4', null],
  ],
  truncated: true,
};
async function openFailure(available: boolean): Promise<void> {
  getJson.mockResolvedValueOnce({
    ...evidence,
    failureSampleAvailable: available,
    observations: { ...evidence.observations, invocationId },
  });
  await renderTimeline();
  await act(async () => screen.getByRole('button').click());
  await waitForReactQuery(() => screen.queryByText('Failures') !== null);
}
async function requestSample(): Promise<void> {
  await act(async () => screen.getByRole('button', { name: 'View failed rows' }).click());
}

it('reads the private sample only on demand and drops it on close', async () => {
  await openFailure(true);
  expect(getJson).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('amount')).toBeNull();
  getJson.mockResolvedValueOnce(sample);
  await requestSample();
  await waitForReactQuery(() => screen.queryByText('amount') !== null);
  expect(getJson).toHaveBeenLastCalledWith(
    '/runs/run-1/events/4/dbt-failure-sample?tenantId=tenant-1&projectId=project-1&environmentId=env-1'
  );
  const table = screen.getByRole('table', { name: 'Failed rows' });
  expect(table.textContent).toContain('-100.00000000001');
  expect(table.textContent).toContain('NULL');
  expect(screen.getByText('The sample contains only the first 10 rows.')).toBeTruthy();
  await act(async () => {
    fireEvent.keyDown(document, { key: 'Escape' });
  });
  await waitForReactQuery(() => screen.queryByRole('dialog') === null);
  expect(screen.queryByText('amount')).toBeNull();
  expect(getJson).toHaveBeenCalledTimes(2);
});
it('marks a capture failure without making a second request', async () => {
  await openFailure(false);
  expect(screen.getByText('Failed rows unavailable')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'View failed rows' })).toBeNull();
  expect(getJson).toHaveBeenCalledTimes(1);
});
it.each([
  { ...sample, invocationId: '2d8e929a-1283-4f20-a2a8-07ee765b1bed' },
  { ...sample, columns: ['first', 'password'] },
])('ignores a mismatched sample %#', async (foreign) => {
  await openFailure(true);
  getJson.mockResolvedValueOnce(foreign);
  await requestSample();
  await waitForReactQuery(() => screen.queryByText('Failed rows unavailable') !== null);
  expect(screen.queryByText('amount')).toBeNull();
  expect(getJson).toHaveBeenCalledTimes(2);
});
it('does not present a sample that arrived after a scope switch', async () => {
  await openFailure(true);
  const active = sessionContext.getWorkspaceScope();
  getJson.mockImplementationOnce(async () => {
    vi.spyOn(sessionContext, 'getWorkspaceScope').mockReturnValue({ ...active, tenantId: 'other' });
    return sample;
  });
  await requestSample();
  await waitForReactQuery(() => screen.queryByText('Failed rows unavailable') !== null);
  expect(screen.queryByText('amount')).toBeNull();
});
