import {
  resolveDvtPostgresPublication,
  DvtPostgresPublicationEvidenceSchema,
  type DvtPostgresPublicationEvidence,
  type PlanRecord,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import { describe, expect, it, vi } from 'vitest';

import type { AuthorizedExecutionContext } from '../../../src/application/ports/auth.js';
import { GetRunStatusUseCase } from '../../../src/application/services/getRunStatusUseCase.js';
import { TenantId } from '../../../src/domain/auth/types.js';

import { admission, PLAN_REF, publicationWorkload } from './dvtRunContext.test-support.js';

const queryContext: AuthorizedExecutionContext<{ kind: 'query'; name: 'run:view' }> = {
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
  authorizedAt: new Date('2026-09-15T00:00:00Z'),
};

const scope = { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'env-a' };
const planIdentity = { planId: PLAN_REF.planId, planVersion: PLAN_REF.planVersion };
const identity = { ...scope, ...planIdentity, runId: 'run-1', logicalAttemptId: 2 };
const ids = ['a', 'b', 'c'];
const workloads = ids.map((id) => publicationWorkload(id));

function publicationEvidence(id: string): DvtPostgresPublicationEvidence {
  const workload = publicationWorkload(id);
  const { target } = resolveDvtPostgresPublication(workload);
  const { profileId, toolIdentity, schemaDigestSha256, artifact, semanticPlanSha256 } =
    workload.targetProjection;
  return DvtPostgresPublicationEvidenceSchema.parse({
    evidenceType: 'dvt-postgres-publication',
    environmentId: identity.environmentId,
    plan: { ...planIdentity, sha256: PLAN_REF.sha256 },
    workloadSha256: sha256HexUtf8(jcsCanonicalize(workload)),
    semanticPlanSha256,
    projection: {
      profileId,
      toolIdentity,
      schemaDigestSha256,
      sqlArtifact: {
        storageUri: artifact.storageUri,
        sha256: artifact.sha256,
        sizeBytes: artifact.sizeBytes,
      },
    },
    target: {
      connectionRef: target.connectionRef,
      schema: target.schema,
      relation: target.relation,
    },
    publication: { nodeId: id, token: id.repeat(64), predecessorToken: null, outcome: 'created' },
    rowsWritten: 3,
    rowsInTarget: 3,
    startedAt: '2026-09-15T10:00:01.000Z',
    completedAt: '2026-09-15T10:00:02.000Z',
    durationMs: 1000,
  });
}

function completedEvent(
  stepId: string,
  patch: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    ...identity,
    eventId: 'completed-' + stepId,
    eventType: 'StepCompleted',
    stepId,
    engineAttemptId: 1,
    idempotencyKey: 'idem-' + stepId,
    payloadVersion: 1,
    emittedAt: '2026-09-15T10:00:02.000Z',
    persistedAt: '2026-09-15T10:00:02.100Z',
    runSeq: ids.indexOf(stepId) + 1,
    payload: { resultEvidence: publicationEvidence(stepId) },
    ...patch,
  };
}

function retainedPlan(): PlanRecord {
  const {
    materialized: { plan },
    planRecord,
  } = admission(workloads[0]);
  const steps = workloads.map((stepTypeConfig, index) => ({
    ...plan.steps[0]!,
    stepId: ids[index]!,
    stepTypeConfig,
  }));
  const canonicalPlanJson = jcsCanonicalize({
    ...plan,
    steps,
    observability: {
      extra: {
        planPreviewProvenance: { kind: 'dvt-protected-workspace-graph', canvasId: 'canvas-a' },
      },
    },
  });
  return { ...planRecord, canonicalPlanJson, canonicalHash: sha256HexUtf8(canonicalPlanJson) };
}

async function read(
  events: unknown[],
  status = 'COMPLETED',
  steps: Record<string, unknown> = { a: { status: 'COMPLETED', attempts: 1 } }
): ReturnType<GetRunStatusUseCase['execute']> {
  const stateStore = {
    getRunMetadataByRunId: vi.fn().mockResolvedValue({
      ...identity,
      providerRef: {
        provider: 'temporal',
        tenantId: scope.tenantId,
        namespace: 'default',
        workflowId: 'wf-1',
        runId: 'provider-run-1',
      },
    }),
    getSnapshot: vi
      .fn()
      .mockResolvedValue({
        schemaVersion: 1,
        runId: identity.runId,
        status,
        paused: false,
        cancelling: false,
        steps,
      }),
    listEvents: vi.fn().mockResolvedValue(events),
  };
  const engine = {
    getRunStatus: vi.fn().mockResolvedValue({
      runId: 'provider-run-1',
      status,
      ...(status === 'FAILED' ? { execution: { failure: { stepId: 'b', reason: 'failed' } } } : {}),
    }),
  };
  const store = {
    getPlanRecord: vi.fn().mockResolvedValue(retainedPlan()),
    getStoredPlanRef: vi.fn().mockResolvedValue(PLAN_REF),
  };
  const useCase = new GetRunStatusUseCase(
    engine as never,
    engine as never,
    stateStore as never,
    undefined,
    undefined,
    store
  );
  const result = await useCase.execute(
    { runId: identity.runId, enriched: false },
    queryContext as never
  );
  expect(stateStore.listEvents).toHaveBeenCalledOnce();
  return result;
}

describe('GetRunStatusUseCase PostgreSQL receipts', () => {
  it('returns all current receipts in plan order and counts the shared source once', async () => {
    const result = await read([
      completedEvent('c'),
      completedEvent('a', { logicalAttemptId: 1 }),
      completedEvent('b'),
      completedEvent('a'),
    ]);
    expect(result).not.toHaveProperty('publication');
    expect(result.publications).toEqual(ids.map(publicationEvidence));
    expect(result.modelSelection).toMatchObject({
      binding: { canvasId: 'canvas-a' },
      modelIds: ids,
    });
    expect(result.planSummary).toMatchObject({
      nodeCount: 4,
      stepCount: 3,
      sinkTables: ['analytics.a', 'analytics.b', 'analytics.c'],
    });
  });
  it.each(['FAILED', 'CANCELLED', 'RUNNING', 'PAUSED'])(
    'retains a committed step on %s without changing Run status',
    async (status) => {
      const result = await read([completedEvent('a')], status);
      expect(result).toMatchObject({ status, publications: [publicationEvidence('a')] });
    }
  );
  it.each(['FAILED', 'CANCELLED'])(
    'recovers confirmations on %s even if the snapshot lags the terminal state',
    async (status) => {
      const result = await read([completedEvent('a')], status, {});
      expect(result).toMatchObject({ status, publications: [publicationEvidence('a')] });
    }
  );
  it.each([
    { tenantId: 'other' },
    { projectId: 'other' },
    { runId: 'other' },
    { environmentId: 'other' },
    { eventType: 'StepFailed' },
    { stepId: 'b' },
    { logicalAttemptId: 1 },
    { logicalAttemptId: 3 },
    { planId: 'other' },
    { planVersion: '2.0' },
  ])('drops foreign events %o', async (patch) => {
    expect((await read([completedEvent('a', patch)])).publications).toBeUndefined();
  });
  const a = publicationEvidence('a');
  it.each([
    { target: publicationEvidence('b').target },
    { workloadSha256: '7'.repeat(64) },
    { plan: { ...a.plan, sha256: '7'.repeat(64) } },
    {
      projection: {
        ...a.projection,
        sqlArtifact: { ...a.projection.sqlArtifact, sha256: '9'.repeat(64) },
      },
    },
  ])('discards a swapped receipt %o without hiding another valid step', async (patch) => {
    const events = [
      completedEvent('a', { payload: { resultEvidence: { ...a, ...patch } } }),
      completedEvent('b'),
    ];
    expect((await read(events)).publications).toEqual([publicationEvidence('b')]);
  });
  it('does not choose a winner when the same step has conflicting confirmations', async () => {
    const other = { ...a, publication: { ...a.publication, token: 'e'.repeat(64) } };
    const result = await read([
      completedEvent('a'),
      completedEvent('a', { payload: { resultEvidence: other } }),
    ]);
    expect(result.publications).toBeUndefined();
  });
});
