/** Use actual PostgreSQL catalog identity, snapshot semantics and the worker's artifact store. */
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { URL } from 'node:url';

import { readVerifiedArtifactBytes, resolveContentAddressedArtifactRuntime } from '@dvt/artifacts';
import {
  DBT_DIAGNOSTIC_KIND,
  StoredDbtStepEvidenceSchema,
  StoredDbtTestFailureSampleSchema,
  type DbtStepEvidence,
} from '@dvt/contracts';
import { Client } from 'pg';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

import { createDbtDiagnosticPublisher } from '../../src/runtime/dbtDiagnosticPublisher.js';

const url = process.env['DATABASE_URL'];
const invocationId = randomUUID();
const schema = 'test_' + randomUUID().replaceAll('-', '') + '_dbt_test__audit';
const name = schema + '.orders';
const credentialRef = 'postgres:stored-row-proof';
const inputs = {
  connectionId: 'orders',
  credentialRef,
  request: {
    invocationId,
    schema,
    relation: 'orders',
    database: url ? new URL(url).pathname.slice(1) : '',
    columns: ['order_id', 'amount', 'day', 'flag', 'optional_number'],
  },
};
const receipt: DbtStepEvidence = {
  schemaVersion: DBT_DIAGNOSTIC_KIND,
  tenantId: 'tenant',
  projectId: 'p',
  environmentId: 'dev',
  runId: 'r',
  planId: 'plan',
  planVersion: '1',
  planSha256: '2'.repeat(64),
  stepId: 'test.qa.one',
  logicalAttemptId: 1,
  activityAttempt: 2,
  command: 'test',
  outcome: 'FAILED',
  startedAt: '2026-12-20T13:42:00.000Z',
  finishedAt: '2026-12-20T13:42:01.000Z',
  observations: {
    invocationId,
    events: [],
    malformed: 0,
    truncated: false,
    result: { status: 'fail', failures: 11 },
  },
};
async function publish(source: typeof inputs): Promise<unknown> {
  const root = await mkdtemp(join(tmpdir(), 'raven-failure-sample-'));
  try {
    const config = {
      NODE_ENV: 'test',
      DVT_WORKSPACE_FILES_ROOT: root,
      DVT_POSTGRES_CREDENTIAL_BINDINGS: JSON.stringify({ [credentialRef]: url }),
    };
    const producer = createDbtDiagnosticPublisher(config, () => 2);
    const reader = resolveContentAddressedArtifactRuntime(config, root);
    if (!reader) throw new Error('Artifact reader unavailable');
    const ref = await producer.publish(receipt, source);
    const read = async (locator: { sha256: string; sizeBytes: number }): Promise<unknown> => {
      const storageUri = reader.locateArtifact({ tenantId: 'tenant', sha256: locator.sha256 });
      const bytes = await readVerifiedArtifactBytes(
        { ...locator, storageUri },
        { fileReadRoot: join(root, '.dvt', 'cas'), artifactLabel: 'dbt', uriLabel: 'dbt attempt' }
      );
      return JSON.parse(Buffer.from(bytes).toString('utf8')) as unknown;
    };
    const info = StoredDbtStepEvidenceSchema.parse(await read(ref));
    expect(JSON.stringify(info)).not.toMatch(/9007199254740993|private text|postgres:|password/u);
    expect(info.observations.result?.failures).toBe(11);
    if (!info.failureSampleRef) return undefined;
    return StoredDbtTestFailureSampleSchema.parse(await read(info.failureSampleRef)).sample;
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

describe.runIf(process.env['DVT_PG_INTEGRATION'] === '1')('stored dbt failure sample', () => {
  const db = new Client({ connectionString: url });
  beforeAll(async () => {
    await db.connect();
    await db.query('CREATE SCHEMA ' + schema);
    await db.query(
      'CREATE TABLE ' +
        name +
        " AS SELECT $1::text AS _raven_invocation_id, 9007199254740993::bigint order_id, -20.10::numeric(8,2) amount, date '2026-12-20' AS day, false AS flag, NULL::int optional_number, 'private text' AS note FROM generate_series(1,11)",
      [invocationId]
    );
    await db.query('CREATE VIEW ' + name + '_v AS SELECT * FROM ' + name);
  });
  afterAll(async () => {
    try {
      await db.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
    } finally {
      await db.end();
    }
  });
  it('bounds and verifies the sample separately from native facts', async () => {
    expect(await publish(inputs)).toEqual({
      invocationId,
      columns: inputs.request.columns,
      rows: Array(10).fill(['9007199254740993', '-20.10', '2026-12-20', false, null]),
      truncated: true,
    });
  });
  it.each([
    { columns: ['note'] },
    { relation: 'orders_v' },
    { relation: 'orders;drop' },
    { database: 'other' },
    { invocationId: randomUUID() },
  ])('keeps canonical diagnostics without an unsafe sample %j', async (changes) => {
    expect(
      await publish({ ...inputs, request: { ...inputs.request, ...changes } })
    ).toBeUndefined();
  });
  it('does not capture a replacement for the same test from another run', async () => {
    await db.query('UPDATE ' + name + ' SET _raven_invocation_id=$1', [randomUUID()]);
    expect(await publish(inputs)).toBeUndefined();
  });
});
