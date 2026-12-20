/** Native target plan evidence survives process replacement without executing or replanning the SELECT. */
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

import { canvasPostgresPlanSubject, CANVAS_POSTGRES_PLAN_HISTORY_LIMIT } from '@dvt/contracts';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { CanvasPostgresPlanEvidenceService } from '../../../src/application/services/canvasPostgresPlanEvidence.js';
import { PostgresCanvasPlanStore } from '../../../src/infrastructure/postgres/PostgresCanvasPlanStore.js';

import { createSqlReadTables, seedSqlReadDataset, sqlReadDatasets } from './fixtures.js';
import { fixtureProjection, presentationFixture } from './presentation.fixtures.js';

type Lease = Readonly<{ url: string; dispose(): Promise<void> }>;
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../../scripts/disposable-postgres-database.cjs'
) as {
  allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease>;
};
const adminUrl = process.env.DVT_PG_URL;

describe.skipIf(adminUrl === undefined)('PostgreSQL plan history', () => {
  let lease: Lease, pool: Pool, store: PostgresCanvasPlanStore;
  beforeAll(async () => {
    if (!adminUrl) throw new Error('Native PostgreSQL URL is required.');
    lease = await allocateDisposablePostgresDatabase(adminUrl, 'plan_3116');
    pool = new Pool({ connectionString: lease.url });
    const client = new Client({ connectionString: lease.url });
    try {
      await client.connect();
      await createSqlReadTables(client);
      await seedSqlReadDataset(client, sqlReadDatasets[0]!);
    } finally {
      await client.end();
    }
    store = new PostgresCanvasPlanStore(pool, 'app');
    await store.migrate();
    await store.migrate();
  });
  afterAll(async () => {
    try {
      await pool?.end();
    } finally {
      await lease?.dispose();
    }
  });

  function build(): ReturnType<typeof presentationFixture> & {
    service: CanvasPostgresPlanEvidenceService;
  } {
    const f = presentationFixture(lease.url);
    const projection = fixtureProjection(f.draft, f.externalProducers);
    return {
      ...f,
      service: new CanvasPostgresPlanEvidenceService({
        ...f,
        projection,
        store: new PostgresCanvasPlanStore(pool, 'app'),
      }),
    };
  }
  it('reopens original and paired observations independently after a new service is composed', async () => {
    const h = build();
    const original = canvasPostgresPlanSubject(await h.query.execute(h.request, h.context));
    const pair = canvasPostgresPlanSubject(
      await h.query.execute({ ...h.request, presentation: 'readable' }, h.context)
    );
    expect(pair.readableSqlSha256).toBeDefined();
    const one = await h.service.record({ ...original, requestId: randomUUID() }, h.context);
    const request = { ...pair, requestId: randomUUID() };
    const both = await h.service.record(request, h.context);
    expect(one.observation.readable).toBeUndefined();
    expect(both.observation.readable?.operators.length).toBeGreaterThan(0);
    expect(
      both.observation.original.operators.some(
        (x) => x.kind.includes('Join') || x.kind === 'Nested Loop'
      )
    ).toBe(true);
    const reopened = build();
    const native = vi.spyOn(reopened.validator, 'execute');
    const reader = vi.spyOn(reopened.reader, 'read');
    expect(await reopened.service.list(original, reopened.context)).toEqual([one]);
    expect(await reopened.service.list(pair, reopened.context)).toEqual([both]);
    expect(await reopened.service.record(request, reopened.context)).toEqual(both);
    expect(native).not.toHaveBeenCalled();
    expect(reader).not.toHaveBeenCalled();
    await expect(
      reopened.service.record({ ...original, requestId: request.requestId }, reopened.context)
    ).rejects.toMatchObject({ reason: 'request_conflict' });
    const persisted = JSON.stringify(
      (await pool.query('select * from app.canvas_postgres_plans')).rows
    );
    expect(persisted).not.toMatch(/SELECT |proof-credential|C-001|QUERY PLAN|Filter/i);
    expect(await store.find({ ...one.scope, environmentId: 'other' }, one.requestId)).toBeNull();
  });
  it('keeps one immutable winner under contention, caps history and fails closed on corruption', async () => {
    const h = build();
    const subject = canvasPostgresPlanSubject(await h.query.execute(h.request, h.context));
    const request = { ...subject, requestId: randomUUID() };
    const [first, second] = await Promise.all([
      h.service.record(request, h.context),
      h.service.record(request, h.context),
    ]);
    expect(first).toEqual(second);
    const record = await store.find(first.scope, first.requestId);
    if (!record) throw new Error('Missing receipt.');
    let last = first;
    for (let i = 0; i < CANVAS_POSTGRES_PLAN_HISTORY_LIMIT; i++) {
      last = { ...first, requestId: randomUUID() };
      await store.append({ ...record, evidence: last });
    }
    const history = await h.service.list(subject, h.context);
    expect(history).toHaveLength(CANVAS_POSTGRES_PLAN_HISTORY_LIMIT);
    expect(history[0]).toEqual(last);
    await pool.query(
      "update app.canvas_postgres_plans set content_sha256=repeat('0',64) where request_id=$1",
      [last.requestId]
    );
    await expect(h.service.list(subject, h.context)).rejects.toMatchObject({
      reason: 'history_unavailable',
    });
  });
});
