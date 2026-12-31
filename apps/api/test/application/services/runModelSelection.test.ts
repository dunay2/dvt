/** Prove navigation is bound to the scoped plan and its model steps. */
import type { ExecutionPlan } from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import {
  projectRunPlanSource,
  projectRunPlanEvidence,
} from '../../../src/application/services/runPlanProvenance.js';
import { deriveRunReadEvidenceModel } from '../../../src/application/services/runReadEvidenceModel.js';

const scope = { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' };
const model = 'model.demo.orders';
const selectedUniqueIds = [model, 'model.demo.sales'];
const provenance = {
  kind: 'dbt-project-files',
  canvasId: 'analytics',
  projectRoot: 'analytics',
  selectedUniqueIds,
  contentSetSha256: 'a'.repeat(64),
  analysisSha256: 'b'.repeat(64),
  dbtVersion: '1.10.0',
  executionTarget: {
    provider: 'temporal',
    adapter: 'postgres',
    targetName: 'dev',
    connectionRef: { schemaVersion: 'connection-ref.v1', connectionId: 'db', provider: 'postgres' },
    resolutionSource: 'environment-default',
    credentialRef: 'vault:dbt/dev',
  },
};
const plan: ExecutionPlan = {
  metadata: {
    planId: '1'.repeat(64),
    inputHashSha256: '0'.repeat(64),
    createdAtIso: '2026-10-10T00:00:00Z',
    schemaVersion: '1.0',
    contractVersion: '1.0.0',
    planVersion: '1.0',
    ownership: scope,
  },
  steps: [
    { stepId: model, kind: 'DBT_MODEL', dependsOn: [] },
    { stepId: 'model.demo.sales', kind: 'DBT_TEST', dependsOn: [] },
  ],
  observability: { extra: { planPreviewProvenance: provenance } },
};
describe('run model selection', () => {
  it('retains model steps scoped by the recorded file authority and omits tests', () => {
    expect(projectRunPlanSource(plan, scope).modelSelection).toEqual({
      binding: {
        schemaVersion: 'canvas-authoring-authority-binding.v1',
        canvasId: 'analytics',
        authority: { kind: 'dbt-project-files', projectRoot: 'analytics' },
      },
      modelIds: [model],
    });
  });
  it('retains independent model identities for explicit multi-model navigation', () => {
    expect(
      projectRunPlanSource(
        {
          ...plan,
          steps: selectedUniqueIds.map((stepId) => ({ stepId, kind: 'DBT_MODEL', dependsOn: [] })),
        },
        scope
      ).modelSelection?.modelIds
    ).toEqual(selectedUniqueIds);
  });
  it('retains the build closure in plan order and excludes unselected or unrelated steps', () => {
    const build = { command: 'build', resourceId: model };
    const planPreviewProvenance = { ...provenance, operation: build };
    const snapshot: ExecutionPlan = {
      ...plan,
      observability: { extra: { planPreviewProvenance } },
      steps: [
        { stepId: 'model.demo.sales', kind: 'DBT_BUILD', dependsOn: [] },
        { stepId: 'model.demo.other', kind: 'DBT_BUILD', dependsOn: [] },
        { stepId: model, kind: 'DBT_BUILD', dependsOn: ['model.demo.sales'] },
      ],
    };
    const source = projectRunPlanSource(snapshot, scope);
    expect(source.modelSelection?.modelIds).toEqual(['model.demo.sales', model]);
    expect(source.modelSelection?.binding.authority).toEqual({
      kind: 'dbt-project-files',
      projectRoot: 'analytics',
    });
    expect(
      projectRunPlanSource(snapshot, { ...scope, projectId: 'other' }).modelSelection
    ).toBeUndefined();
    const missing = { ...snapshot, steps: snapshot.steps.slice(0, 1) };
    expect(projectRunPlanSource(missing, scope).modelSelection).toBeUndefined();
  });

  it.each([
    ['build', 'DBT_MODEL'],
    ['build', 'DBT_TEST'],
    ['docs generate', 'DBT_DOCS'],
    ['source freshness', 'DBT_SOURCE_FRESHNESS'],
    ['docs generate', 'DBT_BUILD'],
    ['docs generate', 'DBT_MODEL'],
    [undefined, 'DBT_BUILD'],
  ] as const)('does not navigate a %s declaration as a %s model', (command, kind) => {
    const operation = command ? { command, resourceId: model } : undefined;
    const planPreviewProvenance = { ...provenance, operation };
    const snapshot: ExecutionPlan = {
      ...plan,
      observability: { extra: { planPreviewProvenance } },
      steps: [{ stepId: model, kind, dependsOn: [] }],
    };
    expect(projectRunPlanSource(snapshot, scope).modelSelection).toBeUndefined();
  });
  it('rejects scope changes, unavailable history and malformed protected workloads', () => {
    expect(
      projectRunPlanSource(plan, { ...scope, tenantId: 'other' }).modelSelection
    ).toBeUndefined();
    expect(
      projectRunPlanSource({ ...plan, observability: {} }, scope).modelSelection
    ).toBeUndefined();
    expect(
      projectRunPlanSource(
        {
          ...plan,
          observability: {
            extra: {
              planPreviewProvenance: { kind: 'dvt-protected-workspace-graph', canvasId: 'canvas' },
            },
          },
          steps: [{ kind: 'DVT_POSTGRES_OPERATIONAL_WORKLOAD', stepId: model, dependsOn: [] }],
        },
        scope
      ).modelSelection
    ).toBeUndefined();
  });
});

describe('retained dbt project in a Run snapshot', () => {
  const stored = { ...provenance, dbtVariablesJson: '{"include_fee":false,"threshold":12345}' };
  const record = {
    ...scope,
    planId: plan.metadata.planId,
    planVersion: plan.metadata.planVersion,
    contractVersion: plan.metadata.contractVersion,
    schemaVersion: plan.metadata.schemaVersion,
    sourceRef: 'plan://stored-plan',
    state: 'ACTIVE',
    canonicalHash: 'f'.repeat(64),
    createdAtIso: plan.metadata.createdAtIso,
    updatedAtIso: plan.metadata.createdAtIso,
  } as const;

  function evidence(
    source: unknown,
    patch: Partial<ExecutionPlan> = {},
    identity: Partial<typeof scope> = {}
  ): ReturnType<typeof deriveRunReadEvidenceModel> {
    const canonicalPlanJson = JSON.stringify({
      ...plan,
      ...patch,
      observability: { extra: { planPreviewProvenance: source } },
    });
    const planRecord = { ...record, ...identity, canonicalPlanJson };
    return deriveRunReadEvidenceModel({
      snapshot: { runId: 'run_1', status: 'FAILED' },
      workflowSnapshot: null,
      planId: record.planId,
      planRecord,
      retained: projectRunPlanEvidence(planRecord),
    });
  }

  const git = { repo: 'analytics', path: 'models/orders.sql' };
  it.each([{ sqlArtifact: git }, { graphArtifact: git, sqlArtifact: null }])(
    'requires explicit current provenance for %o',
    (source) => {
      expect(evidence(source).provenance?.authoring).toBeUndefined();
    }
  );
  it.each([
    { kind: 'unknown', sqlArtifact: git },
    { sqlArtifact: git, dbtProjectContentSetSha256: provenance.contentSetSha256 },
  ])('never infers legacy Git evidence from a mixed or tagged source', (source) => {
    expect(evidence(source).provenance?.authoring).toBeUndefined();
  });
  it('does not attach a file or model from a different plan', () => {
    const result = evidence(stored, { metadata: { ...plan.metadata, planId: '7'.repeat(64) } });
    expect(result.provenance?.authoring).toBeUndefined();
    expect(result.modelSelection).toBeUndefined();
  });

  it('projects only the file digest and navigable model steps from a parameterized plan', () => {
    const result = evidence(stored);
    expect(result.provenance?.authoring).toEqual({
      dbtProjectContentSetSha256: provenance.contentSetSha256,
    });
    expect(result.modelSelection?.modelIds).toEqual([model]);
    expect(JSON.stringify(result)).not.toMatch(
      /dbtVariablesJson|include_fee|threshold|12345|credentialRef|vault:|connectionRef|executionTarget|analysisSha256/
    );
  });

  it('keeps the file revision when the selected steps have no navigable model', () => {
    const result = evidence(provenance, {
      steps: [{ stepId: model, kind: 'DBT_TEST', dependsOn: [] }],
    });
    expect(result.provenance?.authoring).toEqual({
      dbtProjectContentSetSha256: provenance.contentSetSha256,
    });
    expect(result.modelSelection).toBeUndefined();
  });

  it.each([{ tenantId: 'other' }, { projectId: 'other' }, { environmentId: 'other' }])(
    'discards model and file identities across scopes',
    (identity) => {
      const result = evidence(stored, {}, identity);
      expect(result.provenance?.authoring).toBeUndefined();
      expect(result.modelSelection).toBeUndefined();
    }
  );

  it.each([
    undefined,
    { ...stored, contentSetSha256: 'invalid' },
    { ...stored, dbtVariablesJson: '{"nested":{}}' },
    { ...stored, graphArtifact: { repo: 'leak', path: 'wrong.sql' } },
    { ...stored, kind: 'unknown' },
  ])('keeps plan identity without attributing an invalid source', (source) => {
    const result = evidence(source);
    expect(result.provenance?.persistedPlan.canonicalPlanSha256).toBe(record.canonicalHash);
    expect(result.provenance?.authoring).toBeUndefined();
    expect(result.modelSelection).toBeUndefined();
  });
});
