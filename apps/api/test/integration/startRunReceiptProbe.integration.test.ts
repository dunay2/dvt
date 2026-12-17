/** Prove receipt precedence on migrated PostgreSQL run and intent state. */
import { createRequire } from 'node:module';

import {
  migratePostgresRuntimeStores,
  PostgresStartRunIntentStore,
  PostgresStateStoreAdapter,
} from '@dvt/adapter-postgres';
import { asIsoUtcString, asNonBlankString } from '@dvt/contracts';
import { Pool } from 'pg';
import { describe, expect, it } from 'vitest';

import type { DuplicateRunProbeResult } from '../../src/application/ports/DuplicateRunProbe.js';
import { PostgresDuplicateRunProbe } from '../../src/infrastructure/startRun/PostgresDuplicateRunProbe.js';

type Lease = Readonly<{ url: string; dispose(): Promise<void> }>;
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../scripts/disposable-postgres-database.cjs'
) as { allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease> };
const adminUrl = process.env['DVT_PG_URL'];
const scope = {
  tenantId: 'tenant-1',
  runId: 'run_0196454a-f0c8-7d37-a8e8-8a7f9afac0f1',
  provider: 'temporal',
  createdAt: asIsoUtcString('2026-12-01T10:00:00.000Z'),
} as const;

async function persistRun(stateStore: PostgresStateStoreAdapter): Promise<void> {
  const identity = {
    tenantId: scope.tenantId,
    runId: scope.runId,
    projectId: 'project-1',
    environmentId: 'dev',
    planId: 'plan-proof',
    planVersion: '1.0',
    logicalAttemptId: 1,
  };
  const eventKey = `${scope.runId}:queued`;
  await stateStore.bootstrapRunTx({
    metadata: {
      ...identity,
      providerRef: {
        tenantId: asNonBlankString(scope.tenantId),
        provider: 'temporal',
        namespace: asNonBlankString('default'),
        workflowId: asNonBlankString('workflow-proof'),
        runId: asNonBlankString('provider-proof'),
      },
    },
    firstEvents: [
      {
        ...identity,
        engineAttemptId: 1,
        eventId: eventKey,
        eventType: 'RunQueued',
        emittedAt: scope.createdAt,
        idempotencyKey: eventKey,
        payloadVersion: 1,
      },
    ],
  });
}

describe.skipIf(adminUrl === undefined)('Native StartRun receipt probe', () => {
  it('distinguishes expiration and gives active intents and persisted Runs precedence', async () => {
    const lease = await allocateDisposablePostgresDatabase(adminUrl!, 'run_replay_2679');
    const pool = new Pool({ connectionString: lease.url, max: 2 });
    const probePool = new Pool({
      connectionString: lease.url,
      options: '-c role=pg_read_all_data',
      max: 2,
    });
    try {
      const stateStore = new PostgresStateStoreAdapter({ pool });
      const startRunIntentStore = new PostgresStartRunIntentStore({ pool });
      await migratePostgresRuntimeStores({ stateStore, startRunIntentStore });
      const probe = new PostgresDuplicateRunProbe({ pool: probePool, schema: 'dvt' });
      const observe = (): Promise<DuplicateRunProbeResult> =>
        probe.findExisting(scope.tenantId, scope.runId);
      expect(await observe()).toEqual({ kind: 'not_found' });

      const claim = await startRunIntentStore.claimIntent({ ...scope, intentId: 'first-attempt' });
      if (claim.kind !== 'acquired') throw new Error('Expected to acquire the first intent.');
      expect(await observe()).toEqual({ kind: 'found_intent', runId: scope.runId });
      expect(await startRunIntentStore.markExpired(claim.receipt)).toBe('applied');
      expect(await observe()).toEqual({ kind: 'expired_intent', runId: scope.runId });
      expect(await probe.findExisting('other-tenant', scope.runId)).toEqual({ kind: 'not_found' });

      await startRunIntentStore.claimIntent({ ...scope, intentId: 'active-attempt' });
      expect(await observe()).toEqual({ kind: 'found_intent', runId: scope.runId });
      await persistRun(stateStore);
      expect(await observe()).toEqual({ kind: 'found_run', runId: scope.runId });
    } finally {
      try {
        await Promise.all([pool.end(), probePool.end()]);
      } finally {
        await lease.dispose();
      }
    }
  });
});
