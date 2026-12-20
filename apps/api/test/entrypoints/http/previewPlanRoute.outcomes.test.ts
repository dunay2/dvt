/**
 * Owned concern: verify PreviewPlan HTTP outcomes against the existing V1 contract.
 * @baseline ADR-0044: Internal rejection definitions do not widen a wire envelope.
 * @decision Exercise the route with named rejection metadata and the real strict parser.
 * @consequence Rejected selections stay renderable without building or storing a plan.
 * @version 1.0.0
 */
import { DVT_REJECTIONS, parsePlanPreviewRejectedOutcome } from '@dvt/contracts';
import { describe, expect, it, vi, type Mock } from 'vitest';

import { AUTHORIZATION_ACTION } from '../../../src/application/ports/accessDecision.js';
import { previewPlanRoute } from '../../../src/entrypoints/http/previewPlanRoute.js';
import {
  GRAPH_SOURCE,
  MODEL_ID,
  PROVENANCE,
} from '../../application/services/resolveAuthorizedPreviewSelection.fixtures.js';

import {
  PREVIEW_PROFILE_GENERIC,
  VALID_PLAN_REF,
  buildPreviewBody,
  buildStoredPlan,
} from './planRouteFixtures.js';
import { createPreviewRequest, createReply } from './planRouteHttpTestSupport.js';
import { createPreviewDeps } from './previewPlanRouteTestSupport.js';

const SCOPED_VALID_PLAN_REF = {
  tenantId: 'tenant-1',
  projectId: 'project-1',
  environmentId: 'env-1',
  planRef: VALID_PLAN_REF,
};

function createAcceptedPreviewDeps(buildPlan: Mock): ReturnType<typeof createPreviewDeps> {
  return createPreviewDeps({
    planner: { buildPlan },
    planStore: {
      storePlanArtifact: vi.fn(async () => VALID_PLAN_REF),
      markStoredPlanArtifactValid: vi.fn(async () => undefined),
      markStoredPlanArtifactInvalid: vi.fn(async () => undefined),
    },
    planValidator: {
      materializeAndValidatePlan: vi.fn(async () => {
        const storedBuild = buildPlan.mock.results.at(-1);
        if (storedBuild === undefined) throw new Error('Expected a stored planner result');
        return {
          accepted: true,
          materialized: {
            plan: (await storedBuild.value).plan,
            executionPolicy: {},
          },
          validation: {
            status: 'OK',
            planId: VALID_PLAN_REF.planId,
            adapterId: 'temporal',
          },
        };
      }),
    },
  });
}

async function executePreviewRequest(
  reply: ReturnType<typeof createReply>,
  deps: ReturnType<typeof createPreviewDeps>,
  request: Parameters<typeof createPreviewRequest>[0]
): Promise<void> {
  await previewPlanRoute(createPreviewRequest(request) as never, reply as never, deps as never);
}

describe('Inspect a saved dbt model during preview', () => {
  const inspectDbtModel = { uniqueId: MODEL_ID, fileSha256: 'c'.repeat(64) };
  const body = buildPreviewBody({
    inspectDbtModel,
    provenance: PROVENANCE,
    graphSource: GRAPH_SOURCE,
    selection: { mode: 'explicit', nodeIds: [MODEL_ID] },
  });
  const command = { id: 'req-compile-dbt', body };
  const grants = [
    AUTHORIZATION_ACTION.workspaceGraphDraftView,
    AUTHORIZATION_ACTION.workspaceFilesView,
  ];
  it.each([0, 1])('denies access before compiling if read grant %i is absent', async (i) => {
    const deps = createPreviewDeps();
    const authorizeMany = vi
      .fn()
      .mockResolvedValue(
        grants.map((_, n) => (i === n ? { ok: false, reason: 'ACTION_NOT_GRANTED' } : { ok: true }))
      );
    Object.assign(deps.authorizer, { authorizeMany });
    const reply = createReply();
    await executePreviewRequest(reply, deps, command);
    expect(reply.statusCode).toBe(403);
    expect(authorizeMany).toHaveBeenCalledWith(
      { principalId: 'principal-1' },
      grants.map((action) =>
        expect.objectContaining({
          resource: 'environment',
          tenantId: { value: 'tenant-1' },
          projectId: { value: 'project-1' },
          environmentId: { value: 'env-1' },
          action,
        })
      ),
      command.id
    );
    expect(deps.previewSelectionResolver.execute).not.toHaveBeenCalled();
    expect(deps.planner.buildPlan).not.toHaveBeenCalled();
  });
  it('keeps the compiled SQL out of the stored artifact and the planner', async () => {
    const plan = {
      ...buildStoredPlan(),
      steps: [{ stepId: MODEL_ID, kind: 'DBT_MODEL', dependsOn: [] }],
    };
    const buildPlan = vi
      .fn()
      .mockResolvedValue({ plan, executionPolicy: {}, canonicalPlanCoreJson: '{}' });
    const deps = createAcceptedPreviewDeps(buildPlan);
    Object.assign(deps.authorizer, {
      authorizeMany: vi.fn().mockResolvedValue([{ ok: true }, { ok: true }]),
    });
    const reply = createReply();
    const dbtModelSql = {
      ...inspectDbtModel,
      originalFilePath: 'models/orders.sql',
      dependencyUniqueIds: [],
      compiledSql: 'select 42 as authorized_only',
    };
    deps.previewSelectionResolver.execute.mockResolvedValue({
      ok: true,
      value: {
        graphSource: GRAPH_SOURCE,
        nodeIds: [MODEL_ID],
        requestedRootNodeIds: [MODEL_ID],
        decisionScopeNodeIds: [MODEL_ID],
        dbtModelSql,
      },
    });
    await executePreviewRequest(reply, deps, command);
    expect(deps.previewSelectionResolver.execute).toHaveBeenCalledWith(
      expect.objectContaining({ inspectDbtModel }),
      expect.anything()
    );
    expect(reply.statusCode).toBe(200);
    expect(reply.payload).toMatchObject({ dbtModelSql });
    expect(reply.headers['Cache-Control']).toBe('no-store');
    expect(buildPlan).toHaveBeenCalledOnce();
    expect(deps.planStore.storePlanArtifact).toHaveBeenCalledOnce();
    expect(
      JSON.stringify([...buildPlan.mock.calls, ...deps.planStore.storePlanArtifact.mock.calls])
    ).not.toContain('authorized_only');
  });
});

describe('previewPlanRoute outcomes', () => {
  it('returns plan and planRef for a generic preview', async () => {
    const reply = createReply();
    const plan = buildStoredPlan();
    const buildPlan = vi.fn(async () => ({
      plan,
      executionPolicy: {},
      canonicalPlanCoreJson: '{}',
    }));
    const deps = createAcceptedPreviewDeps(buildPlan);
    const materializeAndValidatePlan = deps.planValidator.materializeAndValidatePlan;

    await executePreviewRequest(reply, deps, { id: 'req-preview-ok' });

    expect(reply.statusCode).toBe(200);
    expect(reply.payload).toEqual({
      previewProfile: PREVIEW_PROFILE_GENERIC,
      plan,
      planRef: VALID_PLAN_REF,
      persisted: {
        planRecordId: VALID_PLAN_REF.planId,
        canonicalPlanSha256: 'c'.repeat(64),
      },
      validation: { valid: true, warnings: [] },
    });
    expect(buildPlan).toHaveBeenCalledWith(
      expect.objectContaining({
        ownership: {
          tenantId: 'tenant-1',
          projectId: 'project-1',
          environmentId: 'env-1',
        },
      })
    );
    expect(materializeAndValidatePlan).toHaveBeenCalledWith({
      ...SCOPED_VALID_PLAN_REF,
      adapterId: 'temporal',
    });
    expect(deps.planStore.storePlanArtifact).toHaveBeenCalledTimes(1);
    expect(materializeAndValidatePlan).toHaveBeenCalledTimes(1);
    expect(deps.planStore.markStoredPlanArtifactValid).toHaveBeenCalledWith(SCOPED_VALID_PLAN_REF);
    expect(deps.planStore.markStoredPlanArtifactInvalid).not.toHaveBeenCalled();
  });

  it('reuses an already valid stored plan without issuing a duplicate validation transition', async () => {
    const reply = createReply();
    const plan = buildStoredPlan();
    const buildPlan = vi.fn(async () => ({
      plan,
      executionPolicy: {},
      canonicalPlanCoreJson: '{}',
    }));
    const deps = createPreviewDeps({
      planner: { buildPlan },
      planStore: {
        storePlanArtifact: vi.fn(async () => VALID_PLAN_REF),
        markStoredPlanArtifactValid: vi.fn(async () => undefined),
        markStoredPlanArtifactInvalid: vi.fn(async () => undefined),
        getStoredPlanValidationRecord: vi.fn(async () => ({
          planId: VALID_PLAN_REF.planId,
          state: 'VALID',
          storedAtIso: '2026-05-26T00:00:00.000Z',
          updatedAtIso: '2026-05-26T00:00:00.000Z',
        })),
      },
      planValidator: {
        materializeAndValidatePlan: vi.fn(async () => ({
          accepted: true,
          materialized: { plan, executionPolicy: {} },
          validation: {
            status: 'OK',
            planId: VALID_PLAN_REF.planId,
            adapterId: 'temporal',
          },
        })),
      },
    });

    await executePreviewRequest(reply, deps, { id: 'req-preview-valid-reuse' });

    expect(reply.statusCode).toBe(200);
    expect(deps.planStore.getStoredPlanValidationRecord).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      projectId: 'project-1',
      environmentId: 'env-1',
      planId: VALID_PLAN_REF.planId,
    });
    expect(deps.planStore.markStoredPlanArtifactValid).not.toHaveBeenCalled();
  });

  it('returns 422 and marks the stored plan invalid when executability fails', async () => {
    const reply = createReply();
    const plan = buildStoredPlan();
    const validation = {
      status: 'ERROR' as const,
      code: 'REJECTED' as const,
      adapterId: 'temporal',
      planId: VALID_PLAN_REF.planId,
      degradable: false,
      reason: 'Adapter is not configured: temporal',
      cause: 'adapter',
    };
    const deps = createPreviewDeps({
      planner: {
        buildPlan: vi.fn(async () => ({
          plan,
          executionPolicy: {},
          canonicalPlanCoreJson: '{}',
        })),
      },
      planStore: {
        storePlanArtifact: vi.fn(async () => VALID_PLAN_REF),
        markStoredPlanArtifactValid: vi.fn(),
        markStoredPlanArtifactInvalid: vi.fn(async () => undefined),
      },
      planValidator: {
        materializeAndValidatePlan: vi.fn(async () => ({
          accepted: false,
          materialized: { plan, executionPolicy: {} },
          validation,
        })),
      },
    });

    await previewPlanRoute(
      createPreviewRequest({ id: 'req-preview-rejected' }) as never,
      reply as never,
      deps as never
    );

    expect(reply.statusCode).toBe(422);
    expect(reply.payload).toEqual({
      error: {
        type: 'unprocessable',
        reason: 'plan_rejected',
        details: {
          contractVersion: '1.0.0',
          kind: 'plan-invalid',
          previewProfile: PREVIEW_PROFILE_GENERIC,
          plan,
          planRef: VALID_PLAN_REF,
          persisted: {
            planRecordId: VALID_PLAN_REF.planId,
            canonicalPlanSha256: 'c'.repeat(64),
          },
          validation,
        },
      },
    });
    expect(deps.planStore.markStoredPlanArtifactInvalid).toHaveBeenCalledWith({
      ...SCOPED_VALID_PLAN_REF,
      report: expect.objectContaining({ status: 'ERROR', code: 'REJECTED' }),
    });
  });

  it.each([
    {
      code: 'REJECTED' as const,
      cause: 'dependency_gap',
      reason: 'Selected closure is missing required dependencies.',
    },
    { ok: false, ...DVT_REJECTIONS.runDispositionUnsupported },
  ])(
    'returns V1 selection-rejected for $cause without building or storing a plan',
    async (rejection) => {
      const reply = createReply();
      const { code, cause, reason } = rejection;
      const deps = createPreviewDeps({
        previewSelectionResolver: {
          execute: vi.fn(async () => ({ ok: false as const, rejection })),
        },
      });

      await executePreviewRequest(reply, deps, { id: 'req-preview-selection-rejected' });

      expect(reply.statusCode).toBe(422);
      expect(reply.payload).toEqual({
        error: {
          type: 'unprocessable',
          reason: 'plan_rejected',
          details: {
            contractVersion: '1.0.0',
            kind: 'selection-rejected',
            rejection: { code, cause, reason },
          },
        },
      });
      const { details } = (reply.payload as { error: { details: unknown } }).error;
      expect(parsePlanPreviewRejectedOutcome(details)).toEqual({
        contractVersion: '1.0.0',
        kind: 'selection-rejected',
        rejection: { code, cause, reason },
      });
      expect(deps.planner.buildPlan).not.toHaveBeenCalled();
      expect(deps.planStore.storePlanArtifact).not.toHaveBeenCalled();
    }
  );

  it('returns 500 when the planner throws an unexpected error', async () => {
    const reply = createReply();
    const logError = vi.fn();
    const deps = createPreviewDeps({
      planner: {
        buildPlan: vi.fn(async () => {
          throw new Error('unexpected planner failure');
        }),
      },
    });

    await previewPlanRoute(
      createPreviewRequest({
        id: 'req-preview-internal-error',
        body: buildPreviewBody(),
        logError,
      }) as never,
      reply as never,
      deps as never
    );

    expect(reply.statusCode).toBe(500);
    expect(reply.payload).toEqual({
      error: { type: 'internal_server_error', reason: 'internal_error' },
    });
    expect(logError).toHaveBeenCalledTimes(1);
  });
});
