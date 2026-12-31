/** Measured Preview uses a real PostgreSQL target, immutable artifacts and separate Raven storage. */
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

import {
  FileContentAddressedArtifactStore,
  locateFileContentAddressedArtifact,
} from '@dvt/artifacts';
import { postgresPreviewSequence, type CanvasPostgresExperiment } from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { CanvasPostgresExperimentService } from '../../../src/application/services/canvasPostgresExperiment.js';
import { PostgresCanvasExperimentStore } from '../../../src/infrastructure/postgres/experiment/PostgresCanvasExperimentStore.js';
import { PostgresExperimentProbe } from '../../../src/infrastructure/postgres/experiment/PostgresExperimentProbe.js';
import { PreviewArtifactRepository } from '../../../src/infrastructure/postgres/experiment/PreviewArtifactRepository.js';

import { experimentFixture, type ExperimentFixture } from './experiment.fixture.js';
import { createSqlReadTables, seedSqlReadDataset, sqlReadDatasets } from './fixtures.js';

type Lease = Readonly<{ url: string; dispose(): Promise<void> }>;
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../../scripts/disposable-postgres-database.cjs'
) as {
  allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease>;
};
const adminUrl = process.env.DVT_PG_URL;

describe.skipIf(!adminUrl)('PostgreSQL model measurements', () => {
  let lease: Lease, pool: Pool, f: ExperimentFixture, rootPath: string;
  const locateArtifact = ({ tenantId, sha256 }: { tenantId: string; sha256: string }): string =>
    locateFileContentAddressedArtifact({ rootPath, tenantId, sha256 });

  function services(url?: string): {
    service: CanvasPostgresExperimentService;
    probe: PostgresExperimentProbe;
    store: PostgresCanvasExperimentStore;
  } {
    const store = new PostgresCanvasExperimentStore(pool, 'app');
    const artifacts = new PreviewArtifactRepository({
      artifactStore: new FileContentAddressedArtifactStore({ rootPath }),
      locateArtifact,
    });
    const probe = new PostgresExperimentProbe({
      resolveCredential: async (ref) => (ref === 'proof-credential' ? (url ?? lease.url) : null),
    });
    const service = new CanvasPostgresExperimentService({
      ...f,
      store,
      artifacts,
      probe,
      authorizer: {
        authorize: async (_principal, action) => ({
          ok: true as const,
          context: { ...f.context, action: action.action },
        }),
      },
    });
    return { service, probe, store };
  }

  beforeAll(async () => {
    if (!adminUrl) throw new Error('Missing PostgreSQL URL');
    lease = await allocateDisposablePostgresDatabase(adminUrl, 'measurement_4045');
    rootPath = await mkdtemp(join(tmpdir(), 'preview_4045_'));
    pool = new Pool({ connectionString: lease.url });
    const client = new Client({ connectionString: lease.url });
    await client.connect();
    try {
      await createSqlReadTables(client);
      await seedSqlReadDataset(client, sqlReadDatasets[1]!);
    } finally {
      await client.end();
    }
    f = await experimentFixture(lease.url);
    await services().store.migrate();
    await services().store.migrate();
  });

  afterAll(async () => {
    try {
      await pool?.end();
    } finally {
      await lease?.dispose();
      if (rootPath && dirname(resolve(rootPath)) === resolve(tmpdir()))
        await rm(rootPath, { recursive: true, force: true });
    }
  });

  it('proves equivalence, persists ten attempts, verifies original and candidate after reopening', async () => {
    const draft = JSON.stringify(f.draft);
    const { service, probe } = services();
    const executions = vi.spyOn(probe, 'measure');
    const [one, two] = await Promise.all([
      service.measure(f.request, f.context),
      service.measure(f.request, f.context),
    ]);
    expect(executions).toHaveBeenCalledTimes(1);
    expect([one.status, two.status]).toContain('completed');
    const reopened = services();
    const provider = vi.spyOn(reopened.probe, 'measure');
    const history = await reopened.service.list(f.request.subject, f.context);
    const [e] = history.experiments;
    if (!e) throw new Error('Missing campaign');
    expect(e.observation?.snapshot).toMatchObject({
      left: { rows: 5, distinctKeys: 3, nulls: 1, maxFrequency: 2, duplicateKeys: 1 },
      right: { rows: 5, distinctKeys: 3, nulls: 1, maxFrequency: 2, duplicateKeys: 1 },
      outputRows: 7,
      equivalence: 'equal',
      orderChecked: true,
    });
    expect(e.attempts.map(({ pair, variant }) => ({ pair, variant }))).toEqual(
      postgresPreviewSequence
    );
    for (const duration of e.attempts)
      expect(duration).toMatchObject({
        status: 'ok',
        rows: 3,
        truncated: true,
        planningMs: expect.any(Number),
        executionMs: expect.any(Number),
        elapsedMs: expect.any(Number),
      });
    expect(history.volumes).toMatchObject([{ pairs: 4, failures: 0, timeouts: 0 }]);
    for (const key of ['A', 'B'] as const)
      expect(sha256HexUtf8(history.statements![key])).toBe(e.variants[key].statement.sha256);
    expect(e.variants.A.semanticPlanSha256).toBe(f.request.subject.semanticPlanSha256);
    expect(e.variants.A.sql.sha256).not.toBe(e.variants.B.sql.sha256);
    expect(await reopened.service.measure(f.request, f.context)).toEqual(e);
    expect(provider).not.toHaveBeenCalled();
    await expect(
      reopened.service.measure({ ...f.request, limit: 5 }, f.context)
    ).rejects.toMatchObject({ reason: 'request_conflict' });
    expect(await reopened.store.list({ ...e.scope, projectId: 'other' }, 'a'.repeat(64))).toEqual(
      []
    );
    expect(
      await reopened.store.find({ ...e.scope, environmentId: 'other' }, e.request.requestId)
    ).toBeNull();
    expect(JSON.stringify(f.draft)).toBe(draft);
    const stored = await pool.query('select * from app.canvas_postgres_experiments');
    expect(JSON.stringify(stored.rows)).not.toMatch(
      /SELECT |proof-credential|C-001|QUERY PLAN|file:|postgres:\/\//i
    );
  });

  it('keeps forecasts frozen across volumes, excluding different page limits', async () => {
    const { service } = services();
    async function run(limit: number): Promise<CanvasPostgresExperiment> {
      return service.measure(
        { ...f.request, requestId: randomUUID(), targetVolume: 15, limit },
        f.context
      );
    }
    await pool.query(
      'insert into raw.client select * from raw.client;insert into raw.orders select * from raw.orders'
    );
    const high = await run(3);
    expect(high.observation?.forecast).toBeUndefined();
    const forecast = await run(3);
    expect(forecast.observation?.forecast).toMatchObject({ from: 10, to: 20, volume: 15 });
    expect((await run(5)).observation?.forecast).toBeUndefined();
    await pool.query('delete from raw.orders where ctid in (select ctid from raw.orders limit 5)');
    const later = await run(3);
    const history = await services().service.list(f.request.subject, f.context);
    expect(later.observation?.contextSha256).toEqual(forecast.observation?.contextSha256);
    const recovered = history.experiments.find(
      (row) => row.request.requestId === forecast.request.requestId
    );
    expect(recovered).toEqual(forecast);
    expect(history.contrasts).toContainEqual(
      expect.objectContaining({
        requestId: forecast.request.requestId,
        observedRequestId: later.request.requestId,
        measured: expect.objectContaining({
          volume: 15,
          pairs: 4,
          contextSha256: later.observation!.contextSha256,
        }),
      })
    );
    expect(
      history.volumes
        .filter((row) => row.contextSha256 === later.observation!.contextSha256)
        .map((row) => row.volume)
    ).toEqual([10, 15, 20]);
  });

  it('persists the failed second attempt if the measured connection is lost', async () => {
    const connection = new URL(lease.url);
    const name = 'preview_' + randomUUID();
    connection.searchParams.set('application_name', name);
    const { service, store } = services(connection.href);
    const advance = store.advance.bind(store);
    vi.spyOn(store, 'advance').mockImplementation(async (previous, next) => {
      await advance(previous, next);
      if (next.attempts.length === 1 && next.status === 'measuring') {
        const terminated = await pool.query(
          'select pg_terminate_backend(pid,2000) as done from pg_catalog.pg_stat_activity where datname=current_database() and application_name=$1',
          [name]
        );
        expect(terminated.rows).toEqual([{ done: true }]);
      }
    });
    const input = { ...f.request, requestId: randomUUID() };
    const result = await service.measure(input, f.context);
    expect(result.status).toBe('failed');
    expect(result.attempts).toMatchObject([
      { variant: 'A', status: 'ok' },
      { variant: 'B', status: 'failed' },
    ]);
    const reopened = services();
    const executed = vi.spyOn(reopened.probe, 'measure');
    expect(await reopened.service.measure(input, f.context)).toEqual(result);
    expect(executed).not.toHaveBeenCalled();
    const history = await reopened.service.list(input.subject, f.context);
    expect(history.volumes).toContainEqual(expect.objectContaining({ failures: 1 }));
  });

  it('records a real lock timeout and never repeats it on replay', async () => {
    const client = await pool.connect();
    const id = { ...f.request, requestId: randomUUID() };
    try {
      await client.query('begin; lock table raw.client in access exclusive mode');
      const result = await services().service.measure(id, f.context);
      expect(result.status).toBe('timeout');
    } finally {
      await client.query('rollback');
      client.release();
    }
    const { service, probe } = services();
    const measure = vi.spyOn(probe, 'measure');
    expect((await service.measure(id, f.context)).status).toBe('timeout');
    expect(measure).not.toHaveBeenCalled();
  }, 15000);

  it('rejects a missing artifact and a damaged receipt', async () => {
    const { service } = services();
    const { experiments } = await service.list(f.request.subject, f.context);
    const { scope, variants } = experiments[0]!;
    const path = fileURLToPath(
      locateArtifact({ tenantId: scope.tenantId, sha256: variants.B.sql.sha256 })
    );
    await rm(path);
    await expect(service.list(f.request.subject, f.context)).rejects.toMatchObject({
      reason: 'artifact_unavailable',
    });
    await pool.query("update app.canvas_postgres_experiments set content_sha256='broken'");
    await expect(service.list(f.request.subject, f.context)).rejects.toThrow();
  });
});
