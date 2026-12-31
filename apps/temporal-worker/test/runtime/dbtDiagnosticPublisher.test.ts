/** Exercise the shared storage with the actual worker and Run reader configuration. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { readVerifiedArtifactBytes, resolveContentAddressedArtifactRuntime } from '@dvt/artifacts';
import { DBT_DIAGNOSTIC_KIND, type DbtStepEvidence } from '@dvt/contracts';
import { expect, it } from 'vitest';

import { createDbtDiagnosticPublisher } from '../../src/runtime/dbtDiagnosticPublisher.js';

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
    events: [],
    malformed: 0,
    truncated: false,
    result: { status: 'fail', failures: 1 },
  },
};
it('persists immutable bytes and exposes only the digest URI on the event', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dvt-dbt-evidence-'));
  try {
    const config = { NODE_ENV: 'test', DVT_WORKSPACE_FILES_ROOT: root };
    const producer = createDbtDiagnosticPublisher(config, () => 2);
    const reader = resolveContentAddressedArtifactRuntime(config, root);
    if (!reader) throw new Error('Artifact reader unavailable');
    const ref = await producer.publish(receipt);
    expect(ref.storageUri).toBe('cas:sha256:' + ref.sha256);
    expect(await producer.publish(receipt)).toEqual(ref);
    const storageUri = reader.locateArtifact({ tenantId: 'tenant', sha256: ref.sha256 });
    const bytes = await readVerifiedArtifactBytes(
      { ...ref, storageUri },
      { fileReadRoot: join(root, '.dvt', 'cas'), artifactLabel: 'dbt', uriLabel: 'dbt attempt' }
    );
    expect(JSON.parse(Buffer.from(bytes).toString())).toEqual(receipt);
    await expect(
      producer.publish({ ...receipt, stdout: 'not allowed' } as DbtStepEvidence)
    ).rejects.toThrow();
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
it('does not silently write production evidence to disk', async () => {
  const producer = createDbtDiagnosticPublisher({ NODE_ENV: 'production' }, () => 1);
  await expect(producer.publish(receipt)).rejects.toThrow();
});
