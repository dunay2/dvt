/** Build fresh scoped status dependencies and persisted event identities for query tests. */
import { expect, vi } from 'vitest';

import type { AuthorizedExecutionContext } from '../../../src/application/ports/auth.js';
import { TenantId } from '../../../src/domain/auth/types.js';

export const queryContext: AuthorizedExecutionContext<{ kind: 'query'; name: 'run:view' }> = {
  principal: {
    principalId: 'user-1',
    subjectId: 'user-1',
    issuer: 'issuer',
    audience: 'audience',
    principalType: 'user',
    expiresAt: new Date('2030-01-01T00:00:00Z'),
    rawScopes: [],
    assertedTenantIds: ['tenant-a'],
    assertedProjectIds: [],
  },
  scope: { resource: 'tenant', tenantId: TenantId.unsafe('tenant-a') },
  action: { kind: 'query', name: 'run:view' },
  requestId: 'req-1',
  authorizedAt: new Date('2026-03-19T00:00:00Z'),
};

export const expectedOperationalIdentity = {
  tenantId: 'tenant-a',
  projectId: 'proj-1',
  environmentId: 'env-1',
  runId: 'run-1',
  planId: 'plan-1',
  planVersion: '1.0',
  logicalAttemptId: 1,
  provider: 'temporal',
} as const;

export function createStateStore(): {
  getRunMetadataByRunId: ReturnType<typeof vi.fn>;
  getSnapshot: ReturnType<typeof vi.fn>;
  listEvents: ReturnType<typeof vi.fn>;
} {
  return {
    getRunMetadataByRunId: vi.fn(async () => {
      return {
        tenantId: 'tenant-a',
        projectId: 'proj-1',
        environmentId: 'env-1',
        runId: 'run-1',
        planId: 'plan-1',
        planVersion: '1.0',
        logicalAttemptId: 1,
        providerRef: {
          provider: 'temporal' as const,
          tenantId: 'tenant-a',
          namespace: 'default',
          workflowId: 'wf-1',
          runId: 'provider-run-1',
        },
      };
    }),
    getSnapshot: vi.fn(async () => {
      return null;
    }),
    listEvents: vi.fn(async () => {
      return [];
    }),
  };
}

export function persistedEvent(
  id: string,
  eventType: string,
  runSeq: number,
  clock: string,
  attempt = { logical: 1, engine: 1 }
): Record<string, unknown> {
  return {
    runId: 'run-1',
    tenantId: 'tenant-a',
    projectId: 'proj-1',
    environmentId: 'env-1',
    planId: 'plan-1',
    planVersion: '1.0',
    eventType,
    runSeq,
    eventId: 'evt-' + id,
    idempotencyKey: 'idem-' + id,
    payloadVersion: 1,
    engineAttemptId: attempt.engine,
    logicalAttemptId: attempt.logical,
    emittedAt: '2026-04-08T10:' + clock + '.000Z',
    persistedAt: '2026-04-08T10:' + clock + '.100Z',
  };
}

export function statusEngine(
  status: string,
  completedAt?: string
): {
  getRunStatus: ReturnType<typeof vi.fn>;
  getRunEnrichment: ReturnType<typeof vi.fn>;
} {
  return {
    getRunStatus: vi.fn().mockResolvedValue({
      runId: 'provider-run-1',
      status,
      startedAt: '2026-04-08T10:00:00.000Z',
      ...(completedAt && { completedAt }),
    }),
    getRunEnrichment: vi.fn().mockRejectedValue(new Error('Unexpected enrichment')),
  };
}

export const gitPlanReader = {
  async getPlanRecord(input: unknown) {
    expect(input).toEqual({
      tenantId: 'tenant-a',
      projectId: 'proj-1',
      environmentId: 'env-1',
      planId: 'plan-1',
    });
    return {
      tenantId: 'tenant-a',
      projectId: 'proj-1',
      environmentId: 'env-1',
      planId: '9'.repeat(64),
      planVersion: '1.0',
      schemaVersion: '1.0',
      contractVersion: '1.0.0',
      canonicalHash: 'a'.repeat(64),
      canonicalPlanJson: JSON.stringify({
        metadata: {
          planId: '9'.repeat(64),
          planVersion: '1.0',
          schemaVersion: '1.0',
          contractVersion: '1.0.0',
          inputHashSha256: 'b'.repeat(64),
          createdAtIso: '2026-04-08T10:00:00.000Z',
          ownership: {
            tenantId: 'tenant-a',
            projectId: 'proj-1',
            environmentId: 'env-1',
          },
        },
        steps: [],
        observability: {
          extra: {
            transformationFlowRuntime: {
              previewProfile: 'planner-generic-v1',
              executor: 'postgres',
            },
            planPreviewProvenance: {
              kind: 'transformation-git-artifacts',
              graphArtifact: {
                repo: 'acme/warehouse',
                path: 'graphs/orders.flow.yaml',
                ref: 'refs/heads/main',
                commitSha: '1'.repeat(40),
                contentSha256: '2'.repeat(64),
              },
              sqlArtifact: {
                repo: 'acme/warehouse',
                path: 'models/orders_daily.sql',
                ref: 'refs/heads/main',
                commitSha: '3'.repeat(40),
                contentSha256: '4'.repeat(64),
              },
            },
          },
        },
      }),
      sourceRef: 'plan://persisted/plan-1',
      state: 'ACTIVE' as const,
      createdAtIso: '2026-04-08T10:00:00.000Z',
      updatedAtIso: '2026-04-08T10:00:00.000Z',
    };
  },
};

export const registeredTargetAdapterRegistry = {
  isSupported: vi.fn().mockReturnValue(true),
  listSupported: vi.fn().mockReturnValue(['temporal']),
};
