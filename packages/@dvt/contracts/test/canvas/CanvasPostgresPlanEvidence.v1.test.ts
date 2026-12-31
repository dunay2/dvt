import { sha256HexUtf8 } from '@dvt/crypto';
import { describe, it, expect } from 'vitest';

import {
  canvasPostgresPlanSubject,
  CanvasPostgresPlanEvidenceSchema,
  RecordCanvasPostgresPlanSchema,
} from '../../src/contracts/canvas/CanvasPostgresPlanEvidence.v1.js';

const connectionRef = {
  schemaVersion: 'connection-ref.v1' as const,
  provider: 'postgres',
  connectionId: 'warehouse',
};
const semanticPlanSha256 = 'b'.repeat(64);
const subject = canvasPostgresPlanSubject({
  schemaVersion: 'canvas-transform-sql-projection.v1',
  canvasId: 'sales',
  transformNodeId: 'top',
  draftRevision: 'revision-1',
  semanticPlanSha256,
  sql: 'SELECT 1',
  provenance: { sourceRefs: [], literalModel: { connectionRef, semanticPlanSha256 } },
});
const original = {
  sqlSha256: subject.sqlSha256,
  planSha256: 'c'.repeat(64),
  operators: [{ kind: 'Result', depth: 0, totalCost: 0.01, estimatedRows: 1 }],
};
const receipt = {
  schemaVersion: 'canvas-postgres-plan.v1',
  subject,
  requestId: 'b61f67dc-2422-4efb-81ef-fb329c5778fa',
  scope: { tenantId: 'tenant', projectId: 'sales', environmentId: 'dev' },
  connectionRef,
  explain: 'FORMAT JSON',
  observation: {
    observedAt: '2026-12-20T08:30:45.000Z',
    serverVersion: '160012',
    settings: { randomPageCost: 4, seqPageCost: 1 },
    original,
  },
};

describe('Canvas target plan evidence', () => {
  it('derives only digests from the exact selected projection', () => {
    expect(subject.sqlSha256).toBe(sha256HexUtf8('SELECT 1'));
    expect(JSON.stringify(subject)).not.toContain('SELECT');
    expect(CanvasPostgresPlanEvidenceSchema.parse(receipt)).toEqual(receipt);
    expect(
      RecordCanvasPostgresPlanSchema.safeParse({
        ...subject,
        requestId: receipt.requestId,
        sql: 'SELECT 1',
      }).success
    ).toBe(false);
  });
  it('requires the requested pair, disallows foreign projections and raw provider text', () => {
    const changed = { ...subject, readableSqlSha256: sha256HexUtf8('SELECT 2') };
    for (const bad of [
      { ...receipt, subject: changed },
      { ...receipt, subject: { ...subject, sqlSha256: 'a'.repeat(64) } },
      { ...receipt, observation: { ...receipt.observation, readable: original } },
      {
        ...receipt,
        observation: {
          ...receipt.observation,
          original: { ...original, filter: "name='private'" },
        },
      },
      { ...receipt, explain: 'ANALYZE' },
      { ...receipt, connectionRef: { ...connectionRef, provider: 'other' } },
    ])
      expect(CanvasPostgresPlanEvidenceSchema.safeParse(bad).success).toBe(false);
    const readable = { ...original, sqlSha256: changed.readableSqlSha256 };
    expect(
      CanvasPostgresPlanEvidenceSchema.safeParse({
        ...receipt,
        subject: changed,
        observation: { ...receipt.observation, readable },
      }).success
    ).toBe(true);
  });
});
