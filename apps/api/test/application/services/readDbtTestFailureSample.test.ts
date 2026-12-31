/** Independently protect and verify an immutable sample, even after the connection changes. */
import { dbtSampleBindingHash, DbtSampleIdentitySchema } from '@dvt/contracts';
import { expect, it, vi } from 'vitest';

import { AUTHORIZATION_ACTION } from '../../../src/application/ports/accessDecision.js';
import { ReadDbtStepEvidence } from '../../../src/application/services/readDbtStepEvidence.js';
import { ReadDbtTestFailureSample } from '../../../src/application/services/readDbtTestFailureSample.js';

import { query, queryContext, event, evidence } from './dbtEvidenceFixture.js';

const access = { ...queryContext, action: AUTHORIZATION_ACTION.workspaceSourceImportView };
const connection = {
  id: 'warehouse',
  name: 'QA',
  type: 'postgres',
  credentialRef: 'postgres:qa',
  database: 'db',
  sourceObjects: [],
} as const;
const invocationId = '2d8e929a-1283-4f20-a2a8-07ee765b1bec';
const ref = { sha256: 'f'.repeat(64), sizeBytes: 349 };
const observ = { ...evidence.observations, result: { status: 'fail', failures: 1 }, invocationId };
const stored = {
  ...evidence,
  observations: observ,
  failureSampleAvailable: true,
  failureSampleRef: ref,
};
const sample = {
  invocationId,
  columns: ['order_id', 'amount'],
  rows: [['2', '-100']],
  truncated: false,
};
const payload = {
  schemaVersion: 'dbt-test-failure-sample.v1',
  connectionId: connection.id,
  identity: DbtSampleIdentitySchema.strip().parse(evidence),
  bindingSha256: dbtSampleBindingHash({
    connectionId: connection.id,
    credentialRef: connection.credentialRef,
    database: connection.database,
  }),
  sample,
};
function build(
  input: {
    diagnostic?: unknown;
    data?: unknown;
    connection?: Partial<Record<keyof typeof connection, string>>;
  } = {}
): {
  reader: ReadDbtTestFailureSample;
  diagnostics: ReadDbtStepEvidence;
  read: ReturnType<typeof vi.fn>;
  getConnection: ReturnType<typeof vi.fn>;
} {
  const read = vi
    .fn()
    .mockResolvedValueOnce(input.diagnostic ?? stored)
    .mockResolvedValue(input.data ?? payload);
  const getConnection = vi.fn().mockResolvedValue({ ...connection, ...input.connection });
  const diagnostics = new ReadDbtStepEvidence(
    { execute: vi.fn().mockResolvedValue({ items: [event] }) },
    { read }
  );
  return {
    reader: new ReadDbtTestFailureSample(diagnostics, { read }, { getConnection }),
    diagnostics,
    read,
    getConnection,
  };
}

it('keeps the sample locator and all rows private for a logs-only request', async () => {
  const { diagnostics, read } = build();
  await expect(diagnostics.execute(query, queryContext)).resolves.toEqual({
    ...evidence,
    observations: observ,
    failureSampleAvailable: true,
  });
  expect(read).toHaveBeenCalledTimes(1);
});

it('resolves only the sample chosen by the authorized terminal event and current binding', async () => {
  const { reader, read, getConnection } = build();
  await expect(reader.execute(query, queryContext, access)).resolves.toEqual(sample);
  expect(read).toHaveBeenLastCalledWith('tenant-a', ref);
  expect(getConnection).toHaveBeenCalledWith(
    { tenantId: 'tenant-a', projectId: 'p', environmentId: 'dev' },
    'warehouse'
  );
});

it.each([
  { ...access, principal: { ...access.principal, principalId: 'elsewhere' } },
  { ...access, principal: { ...access.principal, issuer: 'elsewhere' } },
  { ...access, scope: { ...access.scope, projectId: { value: 'elsewhere' } } },
  { ...access, scope: { ...access.scope, environmentId: { value: 'elsewhere' } } },
  { ...access, scope: { ...access.scope, tenantId: { value: 'elsewhere' } } },
  queryContext,
])('rejects grants that cannot be combined before artifact I/O %#', async (other) => {
  const { reader, read } = build();
  await expect(reader.execute(query, queryContext, other as typeof access)).resolves.toBeNull();
  expect(read).not.toHaveBeenCalled();
});

it.each([
  { command: 'run' },
  { failureSampleAvailable: false },
  { failureSampleRef: undefined },
  { failureSampleRef: { ...ref, sizeBytes: 16385 } },
  { observations: { ...observ, result: { status: 'pass' } } },
])('requires an opted-in failed test %#', async (change) => {
  const { reader, read } = build({ diagnostic: { ...stored, ...change } });
  await expect(reader.execute(query, queryContext, access)).resolves.toBeNull();
  expect(read).toHaveBeenCalledTimes(1);
});
it.each([
  {
    sample: {
      ...sample,
      invocationId: '2d8e929a-1283-4f20-a2a8-07ee765b1bec'.replace('2d8e', '2d89'),
    },
  },
  { identity: { ...payload.identity, planSha256: 'd'.repeat(64) } },
  { identity: { ...payload.identity, stepId: 'test.qa.two' } },
  { identity: { ...payload.identity, runId: 'other' } },
  { identity: { ...payload.identity, activityAttempt: 1 } },
  { identity: { ...payload.identity, logicalAttemptId: 1 } },
  { identity: { ...payload.identity, environmentId: 'prod' } },
  { sample: { ...sample, rows: Array(11).fill(['2', '-100']) } },
  { sample: { ...sample, columns: ['password', 'secret'] } },
])('rejects substituted evidence %#', async (change) => {
  const { reader, getConnection } = build({ data: { ...payload, ...change } });
  await expect(reader.execute(query, queryContext, access)).resolves.toBeNull();
  expect(getConnection).not.toHaveBeenCalled();
});
it.each([
  { id: 'other' },
  { credentialRef: 'postgres:other' },
  { type: 'snowflake' },
  { database: 'other' },
])('checks the current binding %#', async (change) => {
  const { reader } = build({ connection: change });
  await expect(reader.execute(query, queryContext, access)).resolves.toBeNull();
});
it('does not disclose removed connections or private artifact paths', async () => {
  const { reader, getConnection } = build();
  getConnection.mockRejectedValue(new Error('private credential alias'));
  await expect(reader.execute(query, queryContext, access)).resolves.toBeNull();
});
