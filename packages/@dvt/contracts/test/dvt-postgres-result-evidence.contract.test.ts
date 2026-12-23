import { describe, expect, it } from 'vitest';

import { DvtPostgresPublicationsSchema, StepResultEvidenceSchema } from '../src/index.js';

const EVIDENCE = {
  evidenceType: 'dvt-postgres-publication',
  environmentId: 'env-a',
  plan: {
    planId: 'plan-a',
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
      storageUri: `s3://dvt-artifacts/tenants/tenant-a/${'e'.repeat(64)}`,
      sha256: 'e'.repeat(64),
      sizeBytes: 64,
    },
  },
  target: {
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: 'warehouse-a',
      provider: 'postgres',
    },
    schema: 'analytics',
    relation: 'orders_result',
  },
  publication: {
    nodeId: 'sink-a',
    token: 'f'.repeat(64),
    predecessorToken: null,
    outcome: 'created',
  },
  rowsWritten: 3,
  rowsInTarget: 3,
  startedAt: '2026-09-15T00:00:00.000Z',
  completedAt: '2026-09-15T00:00:01.000Z',
  durationMs: 1000,
} as const;

describe('DVT PostgreSQL result evidence', () => {
  it('requires explicit target rows even for a verified publication', () => {
    const { rowsInTarget: _removed, ...unversioned } = EVIDENCE;
    expect(StepResultEvidenceSchema.safeParse(unversioned).success).toBe(false);
    const verified = {
      ...EVIDENCE,
      publication: { ...EVIDENCE.publication, outcome: 'verified-existing' },
    };
    expect(StepResultEvidenceSchema.safeParse(verified).success).toBe(false);
    expect(StepResultEvidenceSchema.parse({ ...verified, rowsWritten: 0 })).toMatchObject({
      rowsWritten: 0,
      rowsInTarget: 3,
    });
  });

  it('accepts one to three distinct receipts with a common plan and connection', () => {
    const receipts = ['a', 'b', 'c'].map((nodeId) => ({
      ...EVIDENCE,
      target: { ...EVIDENCE.target, relation: nodeId },
      publication: { ...EVIDENCE.publication, nodeId, token: nodeId.repeat(64) },
    }));
    expect(DvtPostgresPublicationsSchema.parse(receipts)).toEqual(receipts);
    expect(DvtPostgresPublicationsSchema.parse([EVIDENCE])).toEqual([EVIDENCE]);
    const [one, two] = receipts;
    const invalid = [
      EVIDENCE,
      [],
      [...receipts, EVIDENCE],
      [one, one],
      [one, { ...two, target: one!.target }],
      [one, { ...two, publication: { ...two!.publication, token: one!.publication.token } }],
      [one, { ...two, publication: { ...two!.publication, nodeId: one!.publication.nodeId } }],
      [one, { ...two, plan: { ...two!.plan, sha256: '2'.repeat(64) } }],
      [one, { ...two, environmentId: 'other' }],
      [
        one,
        {
          ...two,
          target: {
            ...two!.target,
            connectionRef: { ...two!.target.connectionRef, connectionId: 'other' },
          },
        },
      ],
    ];
    for (const value of invalid)
      expect(DvtPostgresPublicationsSchema.safeParse(value).success).toBe(false);
  });

  it('preserves the complete authoritative execution identity', () => {
    expect(StepResultEvidenceSchema.parse(EVIDENCE)).toEqual(EVIDENCE);
  });

  it('rejects evidence without the immutable workload identity', () => {
    const { workloadSha256: _workloadSha256, ...incomplete } = EVIDENCE;

    expect(StepResultEvidenceSchema.safeParse(incomplete).success).toBe(false);
  });

  it.each([undefined, '', '   '])('rejects publication without a usable node ID: %s', (nodeId) => {
    expect(
      StepResultEvidenceSchema.safeParse({
        ...EVIDENCE,
        publication: { ...EVIDENCE.publication, nodeId },
      }).success
    ).toBe(false);
  });

  it('rejects old evidence that has no publication identity member', () => {
    const { nodeId: _nodeId, ...publication } = EVIDENCE.publication;
    expect(StepResultEvidenceSchema.safeParse({ ...EVIDENCE, publication }).success).toBe(false);
  });
});
