import { sha256HexUtf8 } from '@dvt/crypto';
import { describe, expect, it } from 'vitest';

import {
  TransformSqlProjectionRequestSchema,
  TransformSqlProjectionResponseSchema,
} from '../../src/contracts/canvas/TransformSqlProjection.v1.js';

const request = {
  canvasId: 'canvas',
  transformNodeId: 'model',
  semanticPlanSha256: 'a'.repeat(64),
};
const response = {
  schemaVersion: 'canvas-transform-sql-projection.v1',
  ...request,
  draftRevision: 'draft-revision',
  sql: 'select amount from raw.orders',
  provenance: {
    sourceRefs: [],
    modelRefs: [
      {
        canvasId: 'files',
        uniqueId: 'model.demo.orders',
        contentSetSha256: 'b'.repeat(64),
        analysisSha256: 'c'.repeat(64),
      },
    ],
  },
};

describe('Transform SQL inspection contract', () => {
  it('admits explicit readable inspection and a selected relation without client evidence', () => {
    const selected = { ...request, relationId: 'join-1', presentation: 'readable' };
    expect(TransformSqlProjectionRequestSchema.parse(selected)).toEqual(selected);
    expect(
      TransformSqlProjectionRequestSchema.safeParse({ ...selected, resolvedColumns: [] }).success
    ).toBe(false);
    expect(
      TransformSqlProjectionRequestSchema.safeParse({ ...selected, presentation: 'optimized' })
        .success
    ).toBe(false);
    expect(
      TransformSqlProjectionRequestSchema.safeParse({ ...selected, relationId: '' }).success
    ).toBe(false);
  });

  it('only admits scoped estimates for the exact pair of derived statements', () => {
    const compare = { ...request, presentation: 'compare' };
    expect(TransformSqlProjectionRequestSchema.parse(compare)).toEqual(compare);
    for (const field of ['sql', 'comparisonSql', 'analyze', 'credentialRef']) {
      expect(
        TransformSqlProjectionRequestSchema.safeParse({ ...compare, [field]: 'client' }).success
      ).toBe(false);
    }
    const sql = 'SELECT amount FROM raw.orders';
    const root = { kind: 'Seq Scan', depth: 0, estimatedRows: 20, totalCost: 12.3 };
    const original = {
      sqlSha256: sha256HexUtf8(response.sql),
      planSha256: 'd'.repeat(64),
      operators: [root],
    };
    const comparison = {
      scope: { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' },
      connectionRef: {
        schemaVersion: 'connection-ref.v1',
        provider: 'postgres',
        connectionId: 'warehouse',
      },
      serverVersion: '160002',
      observedAt: '2026-12-20T08:00:00.000Z',
      settings: { randomPageCost: 4, seqPageCost: 1 },
      original,
      readable: { ...original, sqlSha256: sha256HexUtf8(sql) },
    };
    const presentation = {
      status: 'rewritten',
      sql,
      steps: [{ rule: 'SQLREAD1.PROJECTION_FUSION', path: '$' }],
      comparison,
    };
    const projected = { ...response, presentation };
    expect(TransformSqlProjectionResponseSchema.parse(projected)).toEqual(projected);
    expect(
      TransformSqlProjectionResponseSchema.safeParse({ ...projected, sql: 'changed' }).success
    ).toBe(false);
    for (const invalid of [
      { ...original, operators: [] },
      { ...original, operators: Array(129).fill(root) },
      { ...original, operators: [{ ...root, depth: 1 }] },
      { ...original, operators: [root, { ...root, depth: 2 }] },
      { ...original, operators: [{ ...root, kind: 'sensitive text' }] },
      { ...original, operators: [{ ...root, filter: 'sensitive' }] },
      { ...original, operators: [{ ...root, totalCost: -1 }] },
      comparison.readable,
    ]) {
      expect(
        TransformSqlProjectionResponseSchema.safeParse({
          ...response,
          presentation: { ...presentation, comparison: { ...comparison, original: invalid } },
        }).success
      ).toBe(false);
    }
  });

  it('keeps original SQL and exposes only an actual ordered presentation result', () => {
    const presentation = {
      status: 'rewritten',
      sql: 'select o.amount from raw.orders o',
      steps: [{ rule: 'SQLREAD1.PROJECTION_FUSION', path: '$' }],
    };
    expect(
      TransformSqlProjectionResponseSchema.parse({
        ...response,
        relationId: 'join-1',
        presentation,
      })
    ).toMatchObject({ sql: response.sql, presentation });
    for (const invalid of [
      { ...presentation, steps: [] },
      { ...presentation, status: 'unchanged' },
      { ...presentation, steps: [{ rule: 'invented-rule', path: '$' }] },
      { status: 'retained', diagnostic: { code: 'missing_resolution', path: '$' }, sql: 'partial' },
    ])
      expect(
        TransformSqlProjectionResponseSchema.safeParse({ ...response, presentation: invalid })
          .success
      ).toBe(false);
    expect(
      TransformSqlProjectionResponseSchema.parse({
        ...response,
        presentation: { status: 'retained', diagnostic: { code: 'missing_resolution', path: '$' } },
      }).sql
    ).toBe(response.sql);
  });

  it('carries authorized projection identity without accepting executable client input', () => {
    expect(TransformSqlProjectionRequestSchema.parse(request)).toEqual(request);
    expect(TransformSqlProjectionResponseSchema.parse(response)).toEqual(response);
    expect(
      TransformSqlProjectionRequestSchema.safeParse({ ...request, sql: 'select 1' }).success
    ).toBe(false);
    expect(TransformSqlProjectionResponseSchema.safeParse({ ...response, rows: [] }).success).toBe(
      false
    );
    expect(
      TransformSqlProjectionResponseSchema.safeParse({ ...response, credentialRef: 'private' })
        .success
    ).toBe(false);
  });

  it.each([undefined, '', 'not-a-digest', 'A'.repeat(64)])(
    'rejects absent or malformed expected revision %s',
    (semanticPlanSha256) => {
      expect(
        TransformSqlProjectionRequestSchema.safeParse({ ...request, semanticPlanSha256 }).success
      ).toBe(false);
    }
  );

  it('requires nonblank SQL, a draft revision and real source or model provenance', () => {
    expect(TransformSqlProjectionResponseSchema.safeParse({ ...response, sql: '  ' }).success).toBe(
      false
    );
    expect(
      TransformSqlProjectionResponseSchema.safeParse({ ...response, draftRevision: '' }).success
    ).toBe(false);
    expect(
      TransformSqlProjectionResponseSchema.safeParse({
        ...response,
        provenance: { sourceRefs: [] },
      }).success
    ).toBe(false);
  });
});
