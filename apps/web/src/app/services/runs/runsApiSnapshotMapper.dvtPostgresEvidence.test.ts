import { describe, expect, it } from 'vitest';

import type { RunSnapshot } from '../../ports/runs';
import { mapUnknownRecordToSnapshot } from './runsApiSnapshotMapper';

const publication = {
  evidenceType: 'dvt-postgres-publication',
  environmentId: 'env-1',
  plan: {
    planId: 'plan-1',
    planVersion: '1.0',
    sha256: 'a'.repeat(64),
  },
  workloadSha256: 'b'.repeat(64),
  semanticPlanSha256: 'c'.repeat(64),
  projection: {
    profileId: 'dvt.vtx2.postgres.project-rel.v1',
    toolIdentity: 'pgsql-deparser@16.1.1',
    schemaDigestSha256: 'd'.repeat(64),
    sqlArtifact: {
      storageUri: 'cas://sha256/' + 'e'.repeat(64),
      sha256: 'e'.repeat(64),
      sizeBytes: 128,
    },
  },
  target: {
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: 'postgresql-local',
      provider: 'postgres',
    },
    schema: 'dvt',
    relation: 'orders_result',
  },
  publication: {
    nodeId: 'sink-1',
    token: 'f'.repeat(64),
    predecessorToken: null,
    outcome: 'created',
  },
  rowsWritten: 3,
  rowsInTarget: 3,
  startedAt: '2026-09-15T10:00:01.000Z',
  completedAt: '2026-09-15T10:00:02.000Z',
  durationMs: 1000,
} as const;

function decode(value: unknown): RunSnapshot['publications'] {
  return mapUnknownRecordToSnapshot({
    runId: 'run-1',
    status: 'FAILED',
    environmentId: publication.environmentId,
    planId: publication.plan.planId,
    planVersion: publication.plan.planVersion,
    publications: value,
  })?.publications;
}

describe('runsApiSnapshotMapper DVT PostgreSQL evidence', () => {
  it('preserves confirmed steps of a failed Run', () => {
    expect(decode([publication])).toEqual([publication]);
  });
  it('does not convert singular evidence into a result', () => {
    const result = mapUnknownRecordToSnapshot({ runId: 'run-1', status: 'COMPLETED', publication });
    expect(result).not.toHaveProperty('publication');
    expect(result?.publications).toBeUndefined();
  });
  it('discards a set with a mismatched scope, malformed or duplicate evidence', () => {
    for (const invalid of [
      [publication, publication],
      [{ ...publication, workloadSha256: 'invalid' }],
      [{ ...publication, environmentId: 'unknown' }],
      [{ ...publication, plan: { ...publication.plan, planId: 'wrong' } }],
      [{ ...publication, rowsInTarget: undefined }],
      [
        {
          ...publication,
          publication: { ...publication.publication, outcome: 'verified-existing' },
        },
      ],
    ])
      expect(decode(invalid)).toBeUndefined();
  });
});
