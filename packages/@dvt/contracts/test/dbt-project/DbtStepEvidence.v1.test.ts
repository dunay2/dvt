/** Pin diagnostic linkage to terminal Steps and exclude arbitrary provider payloads. */
import { expect, it } from 'vitest';

import { RunEventWriteSchema } from '../../src/schema-packs/run-events.js';

const common = {
  eventId: 'evt-1',
  emittedAt: '2026-12-20T13:42:00.000Z',
  tenantId: 'tenant',
  projectId: 'project',
  environmentId: 'dev',
  runId: 'run',
  stepId: 'model.project.orders',
  planId: 'p1',
  planVersion: '1',
  engineAttemptId: 1,
  logicalAttemptId: 2,
  idempotencyKey: 'step-result',
  payloadVersion: 1,
};
const sha256 = 'a'.repeat(64);
const artifactRef = {
  artifactKind: 'dbt-step-diagnostics.v1',
  sha256,
  sizeBytes: 1084,
  storageUri: 'cas:sha256:' + sha256,
  encoding: 'utf-8',
};
const diagnostic = { status: 'available', artifactRef, activityAttempt: 3 };

it.each(['StepCompleted', 'StepFailed'])('validates independent diagnostics on %s', (eventType) => {
  const event = { ...common, eventType };
  const payload = eventType === 'StepFailed' ? { reason: 'DBT_CLI_EXIT_NON_ZERO' } : {};
  const accepted = (value: unknown): boolean =>
    RunEventWriteSchema.safeParse({ ...event, payload: { ...payload, diagnostic: value } }).success;
  expect(RunEventWriteSchema.safeParse(event).success).toBe(true);
  expect(accepted(diagnostic)).toBe(true);
  expect(accepted({ status: 'unavailable' })).toBe(true);
  expect(accepted({ ...diagnostic, stderr: 'unsafe' })).toBe(false);
  expect(accepted({ ...diagnostic, activityAttempt: 0 })).toBe(false);
  expect(
    accepted({
      ...diagnostic,
      artifactRef: { ...artifactRef, storageUri: 'file:///private/project' },
    })
  ).toBe(false);
  expect(accepted({ ...diagnostic, artifactRef: { ...artifactRef, sha256: 'b'.repeat(64) } })).toBe(
    false
  );
});

it('does not accept diagnostic evidence as a Step input or Run output', () => {
  expect(
    RunEventWriteSchema.safeParse({ ...common, eventType: 'StepStarted', payload: { diagnostic } })
      .success
  ).toBe(false);
  const { stepId: _, ...run } = common;
  expect(
    RunEventWriteSchema.safeParse({ ...run, eventType: 'RunCompleted', payload: { diagnostic } })
      .success
  ).toBe(false);
});
