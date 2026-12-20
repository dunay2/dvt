import { describe, expect, it, vi } from 'vitest';

import type { ApiClient } from '../api/createApiClient';
import { makeRunContext } from '../../testing/contractTestUtils';
import { createPlansService } from './plansService';
import { buildApiClientStub, buildPlan, buildValidPlanRef } from './plansService.test.support';

describe('createPlansService import behavior', () => {
  it('uses the backend-owned reference returned with an imported plan', async () => {
    const backendRef = {
      ...buildValidPlanRef(),
      uri: 'dvt-plan://plans/backend-owned-import-ref',
    };
    const postJson = vi.fn(async () => ({ plan: buildPlan(), planRef: backendRef }));
    const service = createPlansService(buildApiClientStub(postJson as ApiClient['postJson']));
    const context = makeRunContext('run-1');

    const plan = await service.importPlan(buildValidPlanRef(), context);

    expect(plan.planRef).toEqual(backendRef);
    expect(postJson).toHaveBeenCalledWith('/plans/import', {
      planRef: buildValidPlanRef(),
      context,
    });
  });

  it('keeps recognized historical metadata without copying an unrelated SQL result', async () => {
    const graphArtifact = { repo: 'analytics', path: 'graph.json', commitSha: 'e'.repeat(40) };
    const persisted = { planRecordId: 'record', canonicalPlanSha256: 'c'.repeat(64) };
    const planSummary = {
      executor: 'postgres',
      nodeCount: 2,
      stepCount: 1,
      sourceTables: ['raw.orders'],
      sinkTables: ['public.report'],
    };
    const postJson = vi.fn().mockResolvedValue({
      plan: buildPlan(),
      planRef: buildValidPlanRef(),
      planSummary,
      persisted,
      provenance: { graphArtifact },
      dbtModelSql: { compiledSql: 'select 42 as authorized_only' },
    });
    const service = createPlansService(buildApiClientStub(postJson));
    const result = await service.importPlan(buildValidPlanRef(), makeRunContext('run-1'));
    expect(result.preview).toEqual({
      summary: planSummary,
      persisted,
      provenance: { graphArtifact },
    });
    expect(JSON.stringify(result)).not.toContain('authorized_only');
  });

  it('ignores malformed optional import metadata while preserving steps', async () => {
    const postJson = vi.fn().mockResolvedValue({
      plan: buildPlan(),
      planRef: buildValidPlanRef(),
      planSummary: { executor: 'dbt', stepCount: '2' },
      persisted: { planRecordId: 'record' },
      provenance: { sqlArtifact: { path: 'report.sql' } },
    });
    const service = createPlansService(buildApiClientStub(postJson));
    const result = await service.importPlan(buildValidPlanRef(), makeRunContext('run-1'));
    expect(result.preview).toEqual({});
    expect(result.steps[0]?.type).toBe('DBT_MODEL');
  });

  it('rejects an imported plan without its authoritative reference', async () => {
    const postJson = vi.fn(async () => ({ plan: buildPlan() }));
    const service = createPlansService(buildApiClientStub(postJson as ApiClient['postJson']));

    await expect(service.importPlan(buildValidPlanRef(), makeRunContext('run-1'))).rejects.toThrow(
      'Invalid plans payload: expected { plan, planRef }'
    );
  });
});
