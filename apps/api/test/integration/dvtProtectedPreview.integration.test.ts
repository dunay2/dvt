/**
 * Owned concern: prove protected DVT plans persist/replay through real PG and artifact-backed services, never file compilation.
 * @decision Retain real PG persistence and replay assertions independently of file compilation.
 * @consequence Protected native DVT keeps its existing missing-capability outcome and never calls the file compiler.
 */
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { PostgresPlanStore } from '@dvt/adapter-postgres';
import {
  DVT_POSTGRES_OPERATIONAL_WORKLOAD_REQUIRED_CAPABILITY,
  DvtOperationalWorkloadContractV1,
  DvtOperationalRunWorkloadV1Schema,
  KNOWN_STEP_KINDS,
  parseExecutionSelection,
  type DvtPreviewConcurrency,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  dependentDraft,
  instanceDraft,
  sharedDraft,
} from '../fixtures/dvtInstancePublicationDraft.js';
import { buildDvtJoinPreviewDraft } from '../fixtures/dvtJoinPreviewFixture.js';
import { buildDvtTerminalTransformPreviewDraft } from '../fixtures/workspaceGraphDraftFixture.js';

import {
  buildDvtPreviewIntegrationUseCase,
  buildDvtPreviewIntegrationContext,
} from './dvtProtectedPreview.integration.fixtures.js';

function previewDraft(
  inputCount: 1 | 2 | 3,
  intent: 'preview' | 'run'
): WorkspaceGraphAuthoringDraft {
  const baseDraft =
    inputCount === 1
      ? buildDvtTerminalTransformPreviewDraft()
      : buildDvtJoinPreviewDraft(inputCount);
  return intent === 'preview'
    ? baseDraft
    : {
        ...baseDraft,
        nodes: baseDraft.nodes.map((node) =>
          node.id === 'transform-orders'
            ? {
                ...node,
                metadata: {
                  ...node.metadata,
                  config: {
                    materialized: 'table',
                    resultTarget: {
                      schemaVersion: 'dvt-transform-result-target.v1',
                      connectionRef: {
                        schemaVersion: 'connection-ref.v1',
                        connectionId: 'local-postgres-proof',
                        provider: 'postgres',
                      },
                      schema: 'analytics',
                      relation: 'orders_result',
                    },
                  },
                },
              }
            : node
        ),
      };
}

const databaseUrl = process.env['DVT_PG_URL'] ?? process.env['DATABASE_URL'];

const describeIfPostgres = databaseUrl === undefined ? describe.skip : describe;

describeIfPostgres('protected DVT Preview integration', () => {
  const scope = {
    tenantId: 'tenant-dvt-preview-it',
    projectId: 'project-dvt-preview-it',
    environmentId: 'env-dvt-preview-it',
  } as const;
  const schema = `dvt_preview_it_${randomUUID().replaceAll('-', '')}`;
  let artifactRoot = '';
  let planStore: PostgresPlanStore;

  beforeAll(async () => {
    artifactRoot = await mkdtemp(path.join(os.tmpdir(), 'dvt-preview-it-'));
    planStore = new PostgresPlanStore({
      connectionString: databaseUrl!,
      schema,
      toExecutablePlan: (buildResult) => ({
        schemaVersion: buildResult.plan.metadata.schemaVersion,
        text: JSON.stringify(buildResult.plan),
      }),
    });
    await planStore.migrate();
  });

  afterAll(async () => {
    await planStore.close();
    const client = new Client({ connectionString: databaseUrl! });
    await client.connect();
    try {
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } finally {
      await client.end();
    }
    await rm(artifactRoot, { recursive: true, force: true });
  });

  function submitPreview(draft: WorkspaceGraphAuthoringDraft) {
    const preview = buildDvtPreviewIntegrationUseCase({ scope, draft, artifactRoot, planStore });
    const context = buildDvtPreviewIntegrationContext(scope);
    return async (
      nodeIds: string[],
      concurrency: DvtPreviewConcurrency = { kind: 'sequential' }
    ) => {
      const command = {
        targetAdapter: 'temporal',
        selection: parseExecutionSelection({ mode: 'upstream', nodeIds }),
        concurrency,
        provenance: { kind: 'dvt-protected-workspace-graph' as const, canvasId: draft.canvas.id! },
      };
      expect(command).not.toHaveProperty('graphSource');
      return preview.execute(command, context);
    };
  }

  function planPreview(draft: WorkspaceGraphAuthoringDraft) {
    const submit = submitPreview(draft);
    return async (nodeIds: string[], concurrency?: DvtPreviewConcurrency) => {
      const result = await submit(nodeIds, concurrency);
      if (result.kind === 'selection-rejected') {
        throw new Error(JSON.stringify(result.rejection));
      }

      expect(result).toMatchObject({
        kind: 'plan-invalid',
        validation: {
          status: 'ERROR',
          code: 'MISSING_CAPABILITY',
          cause: DVT_POSTGRES_OPERATIONAL_WORKLOAD_REQUIRED_CAPABILITY,
        },
      });
      if (result.kind !== 'plan-invalid') {
        throw new Error('Expected persisted plan with the real missing executor capability');
      }
      return result;
    };
  }

  it('requires an independent publication even when its table is not an input', async () => {
    const draft = instanceDraft(instanceDraft(await sharedDraft(), 'tf'), 'gc');
    const baseline = await planPreview(draft)(['gc', 'tf']);
    draft.canvas = {
      ...draft.canvas,
      publicationRequirements: [{ publicationId: 'gc', requires: ['tf'] }],
    };
    const partial = await submitPreview(draft)(['gc']);
    expect(partial).toMatchObject({
      kind: 'selection-rejected',
      rejection: { cause: 'dvt_run_dependent_target' },
    });
    expect(partial).not.toHaveProperty('planRef');
    const selected = await planPreview(draft)(['gc', 'tf']);
    expect(selected.planRef.sha256).not.toEqual(baseline.planRef.sha256);
    expect(selected.plan.steps.map(({ stepId, dependsOn }) => ({ stepId, dependsOn }))).toEqual([
      { stepId: 'tf', dependsOn: [] },
      { stepId: 'gc', dependsOn: ['tf'] },
    ]);
    const controlled = DvtOperationalRunWorkloadV1Schema.parse(
      selected.plan.steps[1]!.stepTypeConfig
    );
    expect(controlled.requiredPublications).toEqual(['tf']);
    expect(controlled.targetProjection.sourceSchemas).toMatchObject([
      { schema: 'canarias', table: 'ventas_gc' },
    ]);
    expect((await planPreview(draft)(['tf', 'gc'])).planRef).toEqual(selected.planRef);
  });

  it.each([
    { publicationStages: [['total'], ['gc']] },
    { publicationRequirements: [{ publicationId: 'gc', requires: ['total'] }] },
  ])('rejects a cycle against a physical input with %j', async (policy) => {
    const draft = await dependentDraft();
    draft.canvas = { ...draft.canvas, ...policy };
    expect(await submitPreview(draft)(['gc', 'tf', 'total'])).toMatchObject({
      kind: 'selection-rejected',
      rejection: { cause: 'dvt_run_dependent_target' },
    });
  });

  it('persists one typed source as a single table publication', async () => {
    const draft = await sharedDraft();
    const model = draft.nodes.find((node) => node.role === 'transform')!;
    const result = await planPreview(draft)([model.id]);
    expect(result.plan.steps).toHaveLength(1);
    const workload = DvtOperationalRunWorkloadV1Schema.parse(result.plan.steps[0]!.stepTypeConfig);
    expect(workload.graph.selectedNodeIds).toEqual([...draft.nodeIds].sort());
    expect(workload.graph.selectedEdgeIds).toEqual(draft.edges.map((edge) => edge.id).sort());
    expect(workload.targetProjection.sourceSchemas).toMatchObject([
      { schema: 'raw', table: 'orders' },
    ]);
    expect(workload.output).toMatchObject({ disposition: 'table', nodeId: model.id });
  });

  it('rejects the whole selection when a required edge closes and restores it when reopened', async () => {
    const draft = instanceDraft(await sharedDraft(), 'gc');
    const original = draft.nodes.find((node) => node.role === 'transform' && !node.definitionId)!;
    const roots = [original.id, 'gc'];
    const baseline = await planPreview(draft)(roots);
    const edge = draft.edges.find((item) => item.targetId === original.id)!;
    const open = edge.metadata;
    edge.metadata = { ...open, executionGate: 'closed' };
    const closed = globalThis.structuredClone(draft);
    const blocked = await submitPreview(draft)(roots);
    expect(blocked).toMatchObject({ kind: 'selection-rejected' });
    expect(blocked).not.toHaveProperty('planRef');
    expect(draft).toEqual(closed);
    edge.metadata = open;
    const reopened = await planPreview(draft)([...roots].reverse());
    expect(reopened.planRef).toEqual(baseline.planRef);
    expect(reopened.planRecord.canonicalHash).toBe(baseline.planRecord.canonicalHash);
    expect(reopened.plan.steps).toEqual(baseline.plan.steps);
  });

  it('reports a cycle between physical publications before plan persistence', async () => {
    const draft = instanceDraft(instanceDraft(await sharedDraft(), 'tf'), 'gc');
    for (const [producer, consumer] of [
      ['gc', 'tf'],
      ['tf', 'gc'],
    ] as const) {
      const node = draft.nodes.find((entry) => entry.id === producer)!;
      const publication = node.instancePublication!;
      node.instancePublication = {
        ...publication,
        resultTarget: {
          ...publication.resultTarget!,
          schema: 'canarias',
          relation: 'ventas_' + consumer,
        },
      };
    }
    const result = await submitPreview(draft)(['gc', 'tf']);
    expect(result).toMatchObject({
      kind: 'selection-rejected',
      rejection: { cause: 'dvt_run_dependent_target' },
    });
  });

  it('keeps the incoming edge of each output when two branches share a physical source', async () => {
    const draft = instanceDraft(await sharedDraft(), 'gc');
    const original = draft.nodes.find(
      (node) => node.role === 'transform' && node.definitionId == null
    )!;
    const sourceId = draft.edges.find((edge) => edge.targetId === original.id)!.sourceId;
    const nodes = draft.nodes.map((node) =>
      node.id === 'gc' ? { ...node, instanceSource: undefined } : node
    );
    const execute = planPreview({ ...draft, nodes });
    const result = await execute(['gc', original.id]);
    expect(result.plan.steps).toHaveLength(2);
    for (const step of result.plan.steps) {
      const workload = DvtOperationalRunWorkloadV1Schema.parse(step.stepTypeConfig);
      expect(workload.graph.selectedNodeIds).toEqual([sourceId, step.stepId].sort());
      expect(workload.graph.selectedEdgeIds).toHaveLength(1);
      expect(workload.targetProjection.sourceSchemas).toMatchObject([{ table: 'orders' }]);
    }
  });

  it('persists a dependent closure with the same plan identity for either selection order', async () => {
    const draft = await dependentDraft();
    const execute = planPreview(draft);
    const roots = ['tf', 'total', 'gc'];
    const plan = await execute(roots, { kind: 'bounded', maxParallel: 2 });
    const steps = plan.plan.steps;
    expect(steps.map(({ stepId, dependsOn }) => ({ stepId, dependsOn }))).toEqual([
      { stepId: 'gc', dependsOn: [] },
      { stepId: 'tf', dependsOn: [] },
      { stepId: 'total', dependsOn: ['gc', 'tf'] },
    ]);
    expect(
      DvtOperationalRunWorkloadV1Schema.parse(steps[2]!.stepTypeConfig).targetProjection
        .sourceSchemas
    ).toMatchObject([
      { schema: 'analytics', table: 'normalizada_gc' },
      { schema: 'analytics', table: 'normalizada_tf' },
    ]);
    const replay = await execute([...roots].reverse(), { kind: 'bounded', maxParallel: 2 });
    expect(replay.planRef).toEqual(plan.planRef);
    draft.canvas = {
      ...draft.canvas,
      publicationRequirements: [{ publicationId: 'total', requires: ['tf'] }],
    };
    const guarded = await planPreview(draft)(roots, { kind: 'bounded', maxParallel: 2 });
    expect(guarded.planRef.sha256).not.toEqual(plan.planRef.sha256);
    expect(guarded.plan.steps[2]!.dependsOn).toEqual(['gc', 'tf']);
    expect(guarded.plan.steps[2]!.stepTypeConfig).toMatchObject({ requiredPublications: ['tf'] });
  }, 30000);

  it('orders independent publications by stage without adding a physical input', async () => {
    const draft = instanceDraft(instanceDraft(await sharedDraft(), 'tf'), 'gc');
    draft.canvas = { ...draft.canvas, publicationStages: [['tf'], ['gc']] };
    const partial = await submitPreview(draft)(['gc']);
    expect(partial).toMatchObject({ kind: 'selection-rejected' });
    const execute = planPreview(draft);
    const ordered = await execute(['gc', 'tf']);
    expect(ordered.plan.steps.map(({ stepId, dependsOn }) => ({ stepId, dependsOn }))).toEqual([
      { stepId: 'tf', dependsOn: [] },
      { stepId: 'gc', dependsOn: ['tf'] },
    ]);
    const controlled = DvtOperationalRunWorkloadV1Schema.parse(
      ordered.plan.steps[1]!.stepTypeConfig
    );
    expect(controlled.requiredPublications).toEqual(['tf']);
    expect(controlled.targetProjection.sourceSchemas).toMatchObject([{ table: 'ventas_gc' }]);
    expect((await execute(['tf', 'gc'])).planRef).toEqual(ordered.planRef);
    draft.canvas = { ...draft.canvas, publicationStages: undefined };
    const free = await planPreview(draft)(['gc', 'tf']);
    expect(free.plan.steps.every((step) => !step.dependsOn.length)).toBe(true);
    expect(free.planRef.sha256).not.toEqual(ordered.planRef.sha256);
  }, 30000);

  it('stores three complete instance publications in one plan independently of root order', async () => {
    const draft = instanceDraft(instanceDraft(await sharedDraft(), 'tf'), 'gc');
    const original = draft.nodes.find(
      (node) => node.role === 'transform' && node.definitionId == null
    )!;
    const roots = ['tf', original.id, 'gc'];
    const execute = planPreview(draft);
    const result = await execute(roots);
    expect(result.plan.steps.map((step) => step.stepId).sort()).toEqual([...roots].sort());
    const tables = new Map([
      [original.id, ['orders', 'result']],
      ['tf', ['ventas_tf', 'normalizada_tf']],
      ['gc', ['ventas_gc', 'normalizada_gc']],
    ]);
    const artifacts = new Set<string>();
    for (const step of result.plan.steps) {
      expect(step.dependsOn).toEqual([]);
      const workload = DvtOperationalRunWorkloadV1Schema.parse(step.stepTypeConfig);
      expect(workload.concurrency).toEqual({ maxInFlight: 1 });
      const [table, relation] = tables.get(step.stepId)!;
      expect(workload.output).toMatchObject({ nodeId: step.stepId, target: { relation } });
      expect(workload.graph).toMatchObject({
        draftRevision: 'revision-dvt-preview-1',
        canvasId: draft.canvas.id,
      });
      expect(workload.graph.selectedNodeIds).toHaveLength(2);
      expect(workload.graph.selectedEdgeIds).toHaveLength(1);
      expect(workload.targetProjection.sourceSchemas).toMatchObject([{ table }]);
      artifacts.add(workload.targetProjection.artifact.sha256);
    }
    expect(artifacts.size).toBe(3);
    const parallel = await execute(roots, { kind: 'bounded', maxParallel: 2 });
    expect(parallel.planRef.sha256).not.toBe(result.planRef.sha256);
    expect(parallel.plan.steps.map((step) => step.stepId)).toEqual(
      result.plan.steps.map((step) => step.stepId)
    );
    for (const step of parallel.plan.steps) {
      expect(DvtOperationalRunWorkloadV1Schema.parse(step.stepTypeConfig).concurrency).toEqual({
        maxInFlight: 2,
      });
    }
    const replay = await execute([...roots].reverse());
    expect(replay).toMatchObject({
      planRef: result.planRef,
      planRecord: { canonicalHash: result.planRecord.canonicalHash },
    });
  }, 30000);

  it.each([
    [1, 'preview'],
    [3, 'run'],
    [2, 'preview'],
    [3, 'preview'],
    [2, 'run'],
  ] as const)(
    'persists and replays %i protected inputs as one %s plan without client graphSource',
    async (inputCount, intent) => {
      const draft = previewDraft(inputCount, intent);
      const execute = planPreview(draft);
      const result = await execute(['transform-orders']);
      expect(result.plan.steps).toEqual([
        expect.objectContaining({
          stepId: 'transform-orders',
          kind: KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD,
          dependsOn: [],
        }),
      ]);
      const workload = DvtOperationalWorkloadContractV1.schema.parse(
        result.plan.steps[0]?.stepTypeConfig
      );
      expect(workload.graph.selectedNodeIds).toEqual([...draft.nodeIds].sort());
      expect(workload.graph.selectedEdgeIds).toEqual(draft.edges.map((edge) => edge.id).sort());
      expect(workload.semantics).toHaveLength(1);
      expect(workload.output.kind).toBe(
        intent === 'preview' ? 'ephemeral-preview' : 'transform-result'
      );
      await expect(
        planStore.getPlanRecordByRef({
          ...scope,
          planRef: result.planRef,
        })
      ).resolves.toMatchObject({
        planId: result.plan.metadata.planId,
        sourceRef: result.planRef.uri,
      });
      await expect(
        planStore.getStoredPlanValidationRecord({
          ...scope,
          planId: result.plan.metadata.planId,
        })
      ).resolves.toMatchObject({
        state: 'INVALID',
      });

      const repeated = await execute(['transform-orders']);
      expect(repeated).toMatchObject({
        kind: 'plan-invalid',
        planRef: result.planRef,
        planRecord: {
          planId: result.planRecord.planId,
          canonicalHash: result.planRecord.canonicalHash,
          canonicalPlanJson: result.planRecord.canonicalPlanJson,
          sourceRef: result.planRecord.sourceRef,
          createdAtIso: result.planRecord.createdAtIso,
        },
        validation: result.validation,
      });
    }
  );
});
