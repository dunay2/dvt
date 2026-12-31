/** Prove diagnostic detail is reachable only from one authorized, terminal event. */
import { expect, it, vi } from 'vitest';

import { ReadDbtStepEvidence } from '../../../src/application/services/readDbtStepEvidence.js';

import {
  query,
  queryContext,
  event,
  sha256,
  diagnostic,
  artifactRef,
  evidence,
} from './dbtEvidenceFixture.js';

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
