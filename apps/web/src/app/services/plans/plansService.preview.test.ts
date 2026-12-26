import { asSha256HexString, parsePlanPreviewProvenance } from '@dvt/contracts';
import type { PlanPreviewInput } from '../../ports/plans';
import { describe, expect, it, vi } from 'vitest';

import type { ApiClient } from '../api/createApiClient';
import { createPlansService } from './plansService';
import {
  buildApiClientStub,
  buildPlan,
  buildPreviewInput,
  buildPreviewPayload,
  buildValidPlanRef,
  createPlanRejectedApiError,
  previewAccepted,
} from './plansService.test.support';

describe('Inspecting an accepted model preview', () => {
  const uniqueId = 'model.analytics.customers';
  const inspectDbtModel = { uniqueId, fileSha256: asSha256HexString('c'.repeat(64)) };
  const provenance = {
    kind: 'dbt-project-files' as const,
    canvasId: 'analytics-canvas',
    projectRoot: 'analytics',
    contentSetSha256: 'a'.repeat(64),
    analysisSha256: 'b'.repeat(64),
    dbtVersion: '1.10.0',
    selectedUniqueIds: [uniqueId],
    executionTarget: {
      provider: 'temporal' as const,
      adapter: 'postgres' as const,
      targetName: 'dev',
      resolutionSource: 'environment-default' as const,
      credentialRef: 'env:DBT_PROFILES_DIR',
      connectionRef: {
        schemaVersion: 'connection-ref.v1' as const,
        connectionId: 'warehouse',
        provider: 'postgres' as const,
      },
    },
  };
  const dbtModelSql = {
    ...inspectDbtModel,
    originalFilePath: 'models/customers.sql',
    dependencyUniqueIds: [],
    compiledSql: 'select 42 as authorized_only',
  };
  function input(): PlanPreviewInput {
    const request = buildPreviewInput();
    if (!request.graphSource) throw new Error('Expected external graph');
    const bound = parsePlanPreviewProvenance(provenance);
    if (bound.kind !== 'dbt-project-files') throw new Error('Expected file identity');
    return { ...request, provenance: bound, inspectDbtModel };
  }
  function service(overrides: Record<string, unknown>): ReturnType<typeof createPlansService> {
    const postJson = vi
      .fn()
      .mockResolvedValue({ ...buildPreviewPayload(), provenance, dbtModelSql, ...overrides });
    return createPlansService(buildApiClientStub(postJson));
  }
  it('exposes SQL only alongside the requested preview', async () => {
    const result = await service({}).previewPlan(input());
    expect(result).toMatchObject({ kind: 'accepted', dbtModelSql });
    if (result.kind === 'accepted')
      expect(JSON.stringify(result.plan)).not.toContain('authorized_only');
  });
  it.each([
    { dbtModelSql: undefined },
    { dbtModelSql: { ...dbtModelSql, fileSha256: 'e'.repeat(64) } },
    { provenance: { ...provenance, canvasId: 'other' } },
    { provenance: { ...provenance, analysisSha256: 'e'.repeat(64) } },
    {
      provenance: {
        ...provenance,
        executionTarget: { ...provenance.executionTarget, targetName: 'other' },
      },
    },
  ])('rejects a missing or crossed response %#', async (patch) => {
    await expect(service(patch).previewPlan(input())).rejects.toThrow();
  });
  it('rejects unsolicited SQL', async () => {
    await expect(service({}).previewPlan(buildPreviewInput())).rejects.toThrow();
  });
});

describe('createPlansService preview behavior', () => {
  it('maps a canonical generic preview and its retry policy', async () => {
    const postJson = vi.fn(async () => buildPreviewPayload(buildPlan({ retryAttempts: 4 })));
    const service = createPlansService(buildApiClientStub(postJson as ApiClient['postJson']));

    const plan = await previewAccepted(service);

    expect(plan.target).toBe('canonical-env');
    expect(plan.steps[0]).toMatchObject({
      id: 'model.analytics.customers',
      type: 'DBT_MODEL',
      name: 'customers',
      nodes: ['model.analytics.customers'],
      policies: { retries: 3 },
    });
    expect(postJson).toHaveBeenCalledWith('/plans/preview', buildPreviewInput());
  });

  it('retains the declared predecessors when reviewing planned steps', async () => {
    const plan = buildPlan();
    const [input] = plan.steps as { stepId: string }[];
    const steps = [input!, { ...input!, stepId: 'totals', dependsOn: [input!.stepId] }];
    const postJson = vi.fn(async () => ({ ...buildPreviewPayload(), plan: { ...plan, steps } }));
    const service = createPlansService(buildApiClientStub(postJson as ApiClient['postJson']));
    const mapped = await previewAccepted(service);
    expect(mapped.steps[1]?.dependsOn).toEqual([input!.stepId]);
  });

  it('uses the step identity when a generic plan omits canonical nodeIds', async () => {
    const postJson = vi.fn(async () => buildPreviewPayload(buildPlan({ includeNodeIds: false })));
    const service = createPlansService(buildApiClientStub(postJson as ApiClient['postJson']));

    const plan = await previewAccepted(service);

    expect(plan.steps[0]?.nodes).toEqual(['model.analytics.customers']);
  });

  it.each(['dependency_gap', 'selected_node_missing', 'cycle_detected'])(
    'returns a typed selection rejection for %s',
    async (cause) => {
      const rejection = { code: 'REJECTED', cause, reason: `Rejected: ${cause}` };
      const postJson = vi.fn(async () => {
        throw createPlanRejectedApiError({
          contractVersion: '1.0.0',
          kind: 'selection-rejected',
          rejection,
        });
      });
      const service = createPlansService(buildApiClientStub(postJson as ApiClient['postJson']));

      await expect(service.previewPlan(buildPreviewInput())).resolves.toEqual({
        kind: 'selection-rejected',
        rejection,
      });
    }
  );

  it('returns plan-invalid with the exact rejected plan identity', async () => {
    const validation = {
      status: 'ERROR',
      code: 'MISSING_CAPABILITY',
      planId: buildValidPlanRef().planId,
      adapterId: 'temporal',
      degradable: false,
      reason: 'The adapter is missing executor.dbt.',
      cause: 'executor.dbt',
    };
    const postJson = vi.fn(async () => {
      throw createPlanRejectedApiError({
        contractVersion: '1.0.0',
        kind: 'plan-invalid',
        ...buildPreviewPayload(),
        validation,
      });
    });
    const service = createPlansService(buildApiClientStub(postJson as ApiClient['postJson']));

    const outcome = await service.previewPlan(buildPreviewInput());

    expect(outcome.kind).toBe('plan-invalid');
    if (outcome.kind === 'plan-invalid') {
      expect(outcome.plan.planRef).toEqual(buildValidPlanRef());
      expect(outcome.validation).toEqual(validation);
    }
  });

  it('does not reinterpret malformed rejection envelopes as product outcomes', async () => {
    const error = createPlanRejectedApiError({
      contractVersion: '1.0.0',
      kind: 'selection-rejected',
      rejection: { code: 'REJECTED' },
    });
    const postJson = vi.fn(async () => {
      throw error;
    });
    const service = createPlansService(buildApiClientStub(postJson as ApiClient['postJson']));

    await expect(service.previewPlan(buildPreviewInput())).rejects.toBe(error);
  });
});
