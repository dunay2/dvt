import { describe, expect, it } from 'vitest';

import {
  DbtProjectGraphProjectionSchema,
  matchesDbtModelSql,
  parsePlanPreviewPersistResponse,
  parsePlanPreviewRequest,
  PLAN_PREVIEW_PROVENANCE_KIND,
  PlanPreviewProvenanceSchema,
  StoredPlanPreviewProvenanceSchema,
} from '../src/index.js';

import { VALID_EXECUTION_PLAN_V1_FIXTURE as plan } from './fixtures/planner-contract.fixtures.js';

const FILE_AUTHORITY = {
  schemaVersion: 'canvas-authoring-authority-binding.v1',
  canvasId: 'canvas-orders',
  authority: { kind: 'dbt-project-files', projectRoot: 'analytics/orders' },
} as const;

const EXECUTION_TARGET = {
  provider: 'temporal',
  adapter: 'postgres',
  targetName: 'production',
  connectionRef: {
    schemaVersion: 'connection-ref.v1',
    connectionId: 'warehouse-production',
    provider: 'postgres',
  },
  resolutionSource: 'environment-default',
  credentialRef: 'env:DBT_PROFILES_DIR',
} as const;

const DBT_PROVENANCE = {
  kind: PLAN_PREVIEW_PROVENANCE_KIND.dbtProjectFiles,
  canvasId: 'canvas-orders',
  projectRoot: 'analytics/orders',
  contentSetSha256: 'a'.repeat(64),
  analysisSha256: 'b'.repeat(64),
  dbtVersion: '1.10.0',
  selectedUniqueIds: ['model.analytics.orders'],
  executionTarget: EXECUTION_TARGET,
} as const;

describe('Inspect an authorized dbt model compilation', () => {
  const uniqueId = DBT_PROVENANCE.selectedUniqueIds[0];
  const inspectDbtModel = { uniqueId, fileSha256: 'd'.repeat(64) };
  const dbtModelSql = {
    ...inspectDbtModel,
    originalFilePath: 'models/orders.sql',
    dependencyUniqueIds: ['model.analytics.customers'],
    compiledSql: 'select 1',
  };
  const { planId, planVersion, schemaVersion } = plan.metadata;
  const response = {
    previewProfile: 'planner-generic-v1',
    plan,
    planRef: {
      uri: 'dvt-plan://plans/orders',
      sha256: 'c'.repeat(64),
      planId,
      planVersion,
      schemaVersion,
    },
    persisted: { planRecordId: planId, canonicalPlanSha256: 'c'.repeat(64) },
    validation: { valid: true, warnings: [] },
    provenance: DBT_PROVENANCE,
    dbtModelSql,
  };
  it('binds accepted SQL to the selected step and file revision', () => {
    const result = parsePlanPreviewPersistResponse(response).dbtModelSql;
    expect(result).toEqual(dbtModelSql);
    expect(matchesDbtModelSql(inspectDbtModel, result)).toBe(true);
    expect(matchesDbtModelSql({ ...inspectDbtModel, fileSha256: 'f'.repeat(64) }, result)).toBe(
      false
    );
    expect(
      matchesDbtModelSql({ ...inspectDbtModel, uniqueId: 'model.analytics.customers' }, result)
    ).toBe(false);
    expect(matchesDbtModelSql(inspectDbtModel, undefined)).toBe(false);
  });
  it.each([
    { provenance: undefined },
    { dbtModelSql: { ...dbtModelSql, uniqueId: 'model.analytics.customers' } },
    { dbtModelSql: { ...dbtModelSql, compiledSql: '' } },
    { plan: { ...plan, steps: plan.steps.slice(0, 1) } },
    { plan: { ...plan, steps: [{ stepId: uniqueId, kind: 'DBT_TEST', dependsOn: [] }] } },
  ])('rejects a receipt outside the selected dbt model %#', (change) => {
    expect(() => parsePlanPreviewPersistResponse({ ...response, ...change })).toThrow();
  });
  const request = {
    context: {
      tenantId: 'tenant',
      projectId: 'project',
      environmentId: 'dev',
      runId: 'probe',
      targetAdapter: 'temporal',
    },
    previewProfile: 'planner-generic-v1',
    persist: true,
    selection: { mode: 'explicit', nodeIds: [uniqueId] },
    graphSource: {
      kind: 'generic-graph-v1',
      sourceFamily: 'dbt',
      sourceVersion: '1.0',
      nodes: [{ nodeId: uniqueId, stepKind: 'DBT_MODEL', dependsOn: [] }],
    },
    provenance: DBT_PROVENANCE,
    inspectDbtModel,
  };
  it('allows one selected file and an exact revision, leaving the legacy request intact', () => {
    expect(parsePlanPreviewRequest(request)).toEqual(request);
  });
  it.each([
    { provenance: undefined },
    { inspectDbtModel: { ...inspectDbtModel, uniqueId: 'model.analytics.other' } },
    { inspectDbtModel: { ...inspectDbtModel, uniqueId: 'seed.analytics.orders' } },
    { inspectDbtModel: { ...inspectDbtModel, compiledSql: 'select 42' } },
    { inspectDbtModel: { uniqueId, fileSha256: 'no' } },
    { selection: { mode: 'explicit', nodeIds: ['model.analytics.other'] } },
  ])('blocks a crossed request %#', (change) => {
    expect(() => parsePlanPreviewRequest({ ...request, ...change })).toThrow();
  });
});

describe('PlanPreviewProvenance.v1', () => {
  it('accepts file-authoritative dbt provenance without credential material', () => {
    expect(PlanPreviewProvenanceSchema.parse(DBT_PROVENANCE)).toEqual(DBT_PROVENANCE);
  });

  it('accepts scalar dbt variables only on server-persisted provenance', () => {
    const resolved = {
      ...DBT_PROVENANCE,
      dbtVariablesJson: '{"minimum_amount":0,"use_minimum":true}',
    };
    expect(StoredPlanPreviewProvenanceSchema.parse(resolved)).toEqual(resolved);
    expect(PlanPreviewProvenanceSchema.safeParse(resolved).success).toBe(false);
    expect(
      StoredPlanPreviewProvenanceSchema.safeParse({
        ...DBT_PROVENANCE,
        dbtVariablesJson: '{"nested":{"a":1}}',
      }).success
    ).toBe(false);
  });

  it('accepts protected DVT graph provenance without browser graph semantics', () => {
    const provenance = {
      kind: PLAN_PREVIEW_PROVENANCE_KIND.dvtProtectedWorkspaceGraph,
      canvasId: 'canvas-orders',
    } as const;

    expect(PlanPreviewProvenanceSchema.parse(provenance)).toEqual(provenance);
  });

  it.each([
    { kind: 'dvt-protected-workspace-graph', canvasId: '' },
    { kind: 'dvt-protected-workspace-graph', canvasId: 'canvas-orders', draftRevision: 'client' },
  ])('rejects invalid protected DVT graph provenance', (provenance) => {
    expect(PlanPreviewProvenanceSchema.safeParse(provenance).success).toBe(false);
  });
  it('accepts transformation provenance only under its explicit discriminator', () => {
    const provenance = {
      kind: PLAN_PREVIEW_PROVENANCE_KIND.transformationGitArtifacts,
      graphArtifact: {
        repo: 'org/repo',
        path: 'graphs/orders.yml',
        ref: 'refs/heads/main',
        commitSha: 'commit-graph',
        contentSha256: 'c'.repeat(64),
      },
      sqlArtifact: {
        repo: 'org/repo',
        path: 'models/orders.sql',
        ref: 'refs/heads/main',
        commitSha: 'commit-sql',
        contentSha256: 'd'.repeat(64),
      },
    } as const;

    expect(PlanPreviewProvenanceSchema.parse(provenance)).toEqual(provenance);
  });

  it.each([
    (({ canvasId: _canvasId, ...provenance }) => provenance)(DBT_PROVENANCE),
    { ...DBT_PROVENANCE, projectRoot: '../analytics' },
    { ...DBT_PROVENANCE, selectedUniqueIds: [] },
    { ...DBT_PROVENANCE, selectedUniqueIds: ['model.analytics.orders', 'model.analytics.orders'] },
    {
      ...DBT_PROVENANCE,
      executionTarget: { ...EXECUTION_TARGET, credentialRef: 'postgres://user:secret@db' },
    },
    {
      ...DBT_PROVENANCE,
      executionTarget: { ...EXECUTION_TARGET, password: 'secret' },
    },
    {
      ...DBT_PROVENANCE,
      executionTarget: { ...EXECUTION_TARGET, connectionRef: undefined },
    },
    {
      ...DBT_PROVENANCE,
      executionTarget: { ...EXECUTION_TARGET, resolutionSource: 'hidden-default' },
    },
  ])('rejects unsafe or secret-bearing dbt provenance', (provenance) => {
    expect(PlanPreviewProvenanceSchema.safeParse(provenance).success).toBe(false);
  });

  it('requires executable dbt projections to expose a matching server target', () => {
    const baseProjection = {
      schemaVersion: 'dbt-project-graph-projection.v1',
      authorityBinding: FILE_AUTHORITY,
      freshness: 'fresh',
      projectRevision: {
        projectRoot: 'analytics/orders',
        projectName: 'analytics',
        contentSetSha256: 'a'.repeat(64),
        analyzedAt: '2026-07-15T10:00:00.000Z',
        analyzerVersion: 'dvt-dbt-analyzer.v1',
        dbtVersion: '1.10.0',
      },
      analysisSha256: 'b'.repeat(64),
      adapterType: 'postgres',
      nodes: [],
      edges: [],
      diagnostics: [],
      executionTarget: EXECUTION_TARGET,
      capabilities: { canPreview: true, canRun: true, codeOnlyResourceCount: 0 },
    } as const;

    expect(DbtProjectGraphProjectionSchema.parse(baseProjection)).toEqual(baseProjection);
    expect(
      DbtProjectGraphProjectionSchema.safeParse({
        ...baseProjection,
        executionTarget: undefined,
      }).success
    ).toBe(false);
    expect(
      DbtProjectGraphProjectionSchema.safeParse({
        ...baseProjection,
        executionTarget: { ...EXECUTION_TARGET, adapter: 'snowflake' },
      }).success
    ).toBe(false);
  });
});
