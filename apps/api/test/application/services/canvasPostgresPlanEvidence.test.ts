/** Exercise the real Canvas projection at the boundary between authorized SQL and persisted plans. */
import { randomUUID } from 'node:crypto';

import {
  PostgresTargetPlanSchema,
  WorkspaceGraphDraftScopeSchema,
  canvasPostgresPlanSubject,
  type CanvasPostgresPlanEvidence,
} from '@dvt/contracts';
import { describe, expect, it, vi, type Mock, type Mocked } from 'vitest';

import type { ICanvasPostgresPlanStore } from '../../../src/application/ports/canvasPostgresPlanStore.js';
import type { WarehouseConnectionCatalogEntry } from '../../../src/application/ports/warehouseSourceImport.js';
import { CanvasPostgresPlanEvidenceService } from '../../../src/application/services/canvasPostgresPlanEvidence.js';
import {
  fixtureProjection,
  presentationFixture,
} from '../../integration/sqlReadProof/presentation.fixtures.js';

type Exercise = Pick<ReturnType<typeof presentationFixture>, 'context' | 'presentation'> &
  Readonly<{
    store: Mocked<ICanvasPostgresPlanStore>;
    catalog: { getConnection: Mock<() => Promise<WarehouseConnectionCatalogEntry>> };
    validator: { execute: Mock };
    service: CanvasPostgresPlanEvidenceService;
    subject: ReturnType<typeof canvasPostgresPlanSubject>;
    request: Parameters<CanvasPostgresPlanEvidenceService['record']>[0];
    observation: CanvasPostgresPlanEvidence['observation'];
  }>;

async function exercise(): Promise<Exercise> {
  const f = presentationFixture('postgres://localhost/proof');
  const subject = canvasPostgresPlanSubject(await f.query.execute(f.request, f.context));
  const request = { ...subject, requestId: randomUUID() };
  const catalog = {
    getConnection: vi.fn(async (): Promise<WarehouseConnectionCatalogEntry> => ({
      id: 'local-postgres-proof',
      type: 'postgres' as const,
      name: 'Proof',
      database: 'proof',
      credentialRef: 'proof-credential',
      sourceObjects: [],
    })),
  };
  const observation = PostgresTargetPlanSchema.parse({
    observedAt: '2026-12-20T12:00:00.000Z',
    serverVersion: '160002',
    settings: { randomPageCost: 4, seqPageCost: 1 },
    original: {
      sqlSha256: subject.sqlSha256,
      planSha256: 'c'.repeat(64),
      operators: [{ kind: 'Result' as const, depth: 0, estimatedRows: 1, totalCost: 1 }],
    },
  });
  const validator = { execute: vi.fn(async () => ({ status: 'valid' as const, observation })) };
  const store = {
    find: vi.fn<ICanvasPostgresPlanStore['find']>().mockResolvedValue(null),
    append: vi
      .fn<ICanvasPostgresPlanStore['append']>()
      .mockImplementation(async (record) => record),
    list: vi.fn<ICanvasPostgresPlanStore['list']>().mockResolvedValue([]),
  };
  const projection = fixtureProjection(f.draft, f.externalProducers);
  const service = new CanvasPostgresPlanEvidenceService({
    catalog,
    projection,
    presentation: f.presentation,
    validator,
    store,
  });
  return {
    context: f.context,
    presentation: f.presentation,
    store,
    catalog,
    validator,
    service,
    subject,
    request,
    observation,
  };
}

describe('protected PostgreSQL plan receipts', () => {
  it('recovers the exact original without repeating planning or reading warehouse metadata', async () => {
    const h = await exercise();
    const saved: CanvasPostgresPlanEvidence = await h.service.record(h.request, h.context);
    expect(saved.observation).toEqual(h.observation);
    expect(JSON.stringify(saved)).not.toContain('proof-credential');
    const [record] = h.store.append.mock.calls[0]!;
    h.store.find.mockResolvedValue(record);
    h.store.list.mockResolvedValue([record]);
    expect(await h.service.record(h.request, h.context)).toEqual(saved);
    expect(await h.service.list(h.subject, h.context)).toEqual([saved]);
    expect(h.validator.execute).toHaveBeenCalledTimes(1);
    expect(h.store.append).toHaveBeenCalledTimes(1);
  });
  it('rejects stale inputs and supplied SQL before provider or storage access', async () => {
    const h = await exercise();
    for (const change of [
      { draftRevision: 'stale' },
      { sqlSha256: h.subject.semanticPlanSha256 },
      { provenanceSha256: h.subject.semanticPlanSha256 },
      { sql: 'DELETE FROM sensitive' },
    ]) {
      await expect(h.service.record({ ...h.request, ...change }, h.context)).rejects.toThrow();
    }
    expect(h.validator.execute).not.toHaveBeenCalled();
    expect(h.store.find).not.toHaveBeenCalled();
  });
  it('requires source metadata permission on reads and writes', async () => {
    const h = await exercise();
    vi.spyOn(h.presentation, 'canReadEvidence').mockResolvedValue(false);
    await expect(h.service.list(h.subject, h.context)).rejects.toMatchObject({
      reason: 'access_denied',
    });
    await expect(h.service.record(h.request, h.context)).rejects.toMatchObject({
      reason: 'access_denied',
    });
    expect(h.catalog.getConnection).not.toHaveBeenCalled();
    expect(h.store.list).not.toHaveBeenCalled();
    expect(h.validator.execute).not.toHaveBeenCalled();
  });
  it('isolates changed credentials and rejects conflicting request replays', async () => {
    const h = await exercise();
    await h.service.record(h.request, h.context);
    const [record] = h.store.append.mock.calls[0]!;
    h.store.find.mockResolvedValue(record);
    const connection = await h.catalog.getConnection();
    h.catalog.getConnection.mockResolvedValue({ ...connection, credentialRef: 'new-binding' });
    expect(await h.service.list(h.subject, h.context)).toEqual([]);
    expect(h.store.list.mock.calls[0]?.[1]).not.toBe(record.bindingSha256);
    await expect(h.service.record(h.request, h.context)).rejects.toMatchObject({
      reason: 'request_conflict',
    });
    expect(h.validator.execute).toHaveBeenCalledTimes(1);
  });
  it('blocks corrupt or out-of-scope stored evidence and incomplete observations', async () => {
    const h = await exercise();
    const saved = await h.service.record(h.request, h.context);
    const [record] = h.store.append.mock.calls[0]!;
    h.store.list.mockResolvedValue([
      {
        ...record,
        evidence: {
          ...saved,
          scope: WorkspaceGraphDraftScopeSchema.parse({ ...saved.scope, tenantId: 'other' }),
        },
      },
    ]);
    await expect(h.service.list(h.subject, h.context)).rejects.toThrow();
    h.observation.original.sqlSha256 = h.subject.semanticPlanSha256;
    await expect(
      h.service.record({ ...h.request, requestId: randomUUID() }, h.context)
    ).rejects.toThrow();
    expect(h.store.append).toHaveBeenCalledTimes(1);
  });
});
