/** Prove diagnostic detail is reachable only from one authorized, terminal event. */
import {
  DBT_DIAGNOSTIC_KIND,
  RunEventRecordSchema,
  type DbtStepEvidence,
  type EventEnvelope,
} from '@dvt/contracts';
import { expect, it, vi } from 'vitest';

import { buildEnvironmentAccessScope } from '../../../src/application/ports/accessDecision.js';
import type { AuthorizedExecutionContext } from '../../../src/application/ports/auth.js';
import { ReadDbtStepEvidence } from '../../../src/application/services/readDbtStepEvidence.js';
import { TenantId, ProjectId, EnvironmentId } from '../../../src/domain/auth/types.js';
const queryContext: AuthorizedExecutionContext<{ kind: 'query'; name: 'run:logs:view' }> = {
  principal: {
    principalId: 'user-1',
    subjectId: 'user-1',
    issuer: 'issuer',
    audience: 'audience',
    principalType: 'user',
    expiresAt: new Date('2030-01-01T00:00:00Z'),
    rawScopes: [],
    assertedTenantIds: ['tenant-a'],
    assertedProjectIds: [],
  },
  scope: buildEnvironmentAccessScope(
    TenantId.unsafe('tenant-a'),
    ProjectId.unsafe('p'),
    EnvironmentId.unsafe('dev')
  ),
  action: { kind: 'query', name: 'run:logs:view' },
  requestId: 'req-1',
  authorizedAt: new Date('2026-03-19T00:00:00Z'),
};

const query = { runId: 'run-1', runSeq: 4 };
const sha256 = 'd'.repeat(64);
const at = '2026-12-20T13:42:00.000Z';
const scope = {
  tenantId: 'tenant-a',
  projectId: 'p',
  environmentId: 'dev',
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
  finishedAt: at,
  observations: { events: [], malformed: 0, truncated: false },
};

function setup(
  change: Record<string, unknown> = {},
  stored: unknown = evidence
): {
  reader: ReadDbtStepEvidence;
  execute: ReturnType<typeof vi.fn>;
  read: ReturnType<typeof vi.fn>;
} {
  const execute = vi.fn(async () => ({ items: [{ ...event, ...change }], nextCursor: null }));
  const read = vi.fn(async () => stored);
  return { reader: new ReadDbtStepEvidence({ execute }, { read }), read, execute };
}

it('reads a single event and resolves the digest under its authorized tenant', async () => {
  const { reader, execute, read } = setup();
  await expect(reader.execute(query, queryContext)).resolves.toEqual(evidence);
  expect(execute).toHaveBeenCalledWith({ runId: 'run-1', afterSeq: 3, limit: 1 }, queryContext);
  expect(read).toHaveBeenCalledWith('tenant-a', { sha256, sizeBytes: 3072 });
});

it.each([
  { runId: 'r2' },
  { runSeq: 5 },
  { tenantId: 'other' },
  { projectId: 'other' },
  { environmentId: 'prod' },
  { eventType: 'StepStarted' },
  { payload: {} },
  {
    payload: { diagnostic: { ...diagnostic, artifactRef: { ...artifactRef, sizeBytes: 999999 } } },
  },
])('refuses other or unavailable event %j before artifact I/O', async (change) => {
  const { reader, read } = setup(change);
  await expect(reader.execute(query, queryContext)).resolves.toBeNull();
  expect(read).not.toHaveBeenCalled();
});

it.each([
  { activityAttempt: 2 },
  { logicalAttemptId: 3 },
  { planId: 'other' },
  { stepId: 'other' },
  { tenantId: 'other' },
  { projectId: 'other' },
  { environmentId: 'prod' },
  { outcome: 'COMPLETED' },
  { profile: 'raw' },
])('refuses substituted content %j', async (change) => {
  const { reader } = setup({}, { ...evidence, ...change });
  await expect(reader.execute(query, queryContext)).resolves.toBeNull();
});

it('does not disclose missing storage details', async () => {
  const { reader, read } = setup();
  read.mockRejectedValue(new Error('private file path'));
  await expect(reader.execute(query, queryContext)).resolves.toBeNull();
});
