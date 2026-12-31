/** One authorized terminal test and its diagnostic. */
import {
  DBT_DIAGNOSTIC_KIND,
  RunEventRecordSchema,
  type DbtStepEvidence,
  type EventEnvelope,
} from '@dvt/contracts';

import { buildEnvironmentAccessScope } from '../../../src/application/ports/accessDecision.js';
import type { AuthorizedExecutionContext } from '../../../src/application/ports/auth.js';
import { TenantId, ProjectId, EnvironmentId } from '../../../src/domain/auth/types.js';
export const queryContext: AuthorizedExecutionContext<{ kind: 'query'; name: 'run:logs:view' }> = {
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

export const query = { runId: 'run-1', runSeq: 4 };
export const sha256 = 'd'.repeat(64);
export const at = '2026-12-20T13:42:00.000Z';
export const scope = {
  tenantId: 'tenant-a',
  projectId: 'p',
  environmentId: 'dev',
  runId: query.runId,
  stepId: 'test.qa.one',
  planId: 'p1',
  planVersion: '1',
  logicalAttemptId: 2,
};
export const artifactRef = {
  artifactKind: DBT_DIAGNOSTIC_KIND,
  sha256,
  sizeBytes: 3072,
  storageUri: 'cas:sha256:' + sha256,
  encoding: 'utf-8',
};
export const diagnostic = { status: 'available', artifactRef, activityAttempt: 3 };
export const event = RunEventRecordSchema.parse({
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
export const evidence: DbtStepEvidence = {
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
