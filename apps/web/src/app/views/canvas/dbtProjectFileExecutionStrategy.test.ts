/**
 * Owned concern: verify file-authoritative execution without conflating Canvas identity.
 * @baseline ADR-0060: dbt files own execution semantics; Canvas renders their projection.
 * @decision Assert shared presentation and provider execution identities from one projection.
 * @consequence Visual hard cuts cannot silently change the server-verified planner graph.
 * @version 1.0.0
 */
import { DbtProjectGraphProjectionSchema, type DbtProjectGraphProjection } from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import {
  buildDbtProjectFileExecutionDraftSignature,
  buildDbtProjectFilePlannerProjection,
  buildDbtProjectFileExecutionStrategy,
  buildDbtProjectFilePreviewProvenance,
  isDbtProjectFilePreviewProvenanceCurrent,
} from './dbtProjectFileExecutionStrategy';
import { projectDbtProjectGraphToCanonicalCanvas } from './dbtProjectFileProjection';

function buildProjection(overrides: Record<string, unknown> = {}): DbtProjectGraphProjection {
  return DbtProjectGraphProjectionSchema.parse({
    schemaVersion: 'dbt-project-graph-projection.v1',
    authorityBinding: {
      schemaVersion: 'canvas-authoring-authority-binding.v1',
      canvasId: 'analytics-canvas',
      authority: { kind: 'dbt-project-files', projectRoot: 'analytics' },
    },
    freshness: 'fresh',
    projectRevision: {
      projectRoot: 'analytics',
      projectName: 'analytics',
      contentSetSha256: '1'.repeat(64),
      analyzedAt: '2026-07-15T10:00:00.000Z',
      analyzerVersion: 'dbt-cli-v1',
      dbtVersion: '1.10.0',
    },
    analysisSha256: '2'.repeat(64),
    adapterType: 'postgres',
    nodes: [
      {
        uniqueId: 'model.analytics.orders',
        resourceType: 'model',
        name: 'orders',
        packageName: 'analytics',
        originalFilePath: 'models/orders.sql',
        materialized: 'table',
        columns: [],
        tags: [],
        visualEditability: { status: 'editable', operations: ['edit-sql'] },
      },
    ],
    edges: [],
    diagnostics: [],
    executionTarget: {
      provider: 'server-config',
      adapter: 'postgres',
      targetName: 'development',
      credentialRef: 'vault:dbt/development',
      connectionRef: {
        schemaVersion: 'connection-ref.v1',
        connectionId: 'warehouse-development',
        provider: 'postgres',
      },
      resolutionSource: 'environment-default',
    },
    capabilities: { canPreview: true, canRun: true, codeOnlyResourceCount: 0 },
    ...overrides,
  });
}

describe('dbt project file execution strategy', () => {
  it('preserves dependencies through ephemeral models without trying to run a CTE', () => {
    const order = buildProjection().nodes[0]!;
    const stage = { ...order, uniqueId: 'model.analytics.stage', name: 'stage' };
    const values = {
      ...order,
      uniqueId: 'model.analytics.values',
      name: 'values',
      materialized: 'ephemeral',
    };
    const projection = buildProjection({
      nodes: [stage, values, order],
      edges: [
        {
          id: 'a',
          sourceUniqueId: stage.uniqueId,
          targetUniqueId: values.uniqueId,
          relation: 'dependency',
        },
        {
          id: 'b',
          sourceUniqueId: values.uniqueId,
          targetUniqueId: order.uniqueId,
          relation: 'dependency',
        },
      ],
    });
    expect(projectDbtProjectGraphToCanonicalCanvas(projection).nodes).toHaveLength(3);
    expect(buildDbtProjectFileExecutionStrategy(projection)).toMatchObject({
      plannerGraphSource: {
        nodes: [
          { nodeId: order.uniqueId, dependsOn: [stage.uniqueId] },
          { nodeId: stage.uniqueId, dependsOn: [] },
        ],
      },
    });
  });

  it('binds planner preview to the analyzed revision and server-owned target', () => {
    const projection = buildProjection();
    expect(projectDbtProjectGraphToCanonicalCanvas(projection).nodes).toMatchObject([
      { id: 'model.analytics.orders', kind: 'dvt:transform', pluginId: 'dvt' },
    ]);
    expect(buildDbtProjectFileExecutionStrategy(projection)).toEqual({
      kind: 'dbt_project_file_preview',
      previewProfile: 'planner-generic-v1',
      sourceFamily: 'dbt',
      canvasId: 'analytics-canvas',
      projectRoot: 'analytics',
      contentSetSha256: '1'.repeat(64),
      analysisSha256: '2'.repeat(64),
      dbtVersion: '1.10.0',
      executionTarget: {
        provider: 'server-config',
        adapter: 'postgres',
        targetName: 'development',
        credentialRef: 'vault:dbt/development',
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          connectionId: 'warehouse-development',
          provider: 'postgres',
        },
        resolutionSource: 'environment-default',
      },
      plannerGraphSource: {
        kind: 'generic-graph-v1',
        sourceFamily: 'dbt',
        sourceVersion: '1.0',
        nodes: [
          {
            nodeId: 'model.analytics.orders',
            stepKind: 'DBT_MODEL',
            dependsOn: [],
            metadata: {
              displayName: 'orders',
              tags: {
                kind: 'dbt:model',
                pluginId: 'dbt',
                role: 'transform',
              },
            },
          },
        ],
      },
    });
  });

  it('fails closed when the projection does not advertise Preview', () => {
    const projection = buildProjection({
      freshness: 'invalid',
      capabilities: { canPreview: false, canRun: false, codeOnlyResourceCount: 0 },
      executionTarget: undefined,
      adapterType: undefined,
    });

    expect(buildDbtProjectFileExecutionStrategy(projection)).toEqual({
      kind: 'not_executable',
    });
  });

  it('defaults to the executable workspace only when no project resource is selected', () => {
    const strategy = buildDbtProjectFileExecutionStrategy(buildProjection());
    expect(strategy.kind).toBe('dbt_project_file_preview');
    if (strategy.kind !== 'dbt_project_file_preview') return;

    expect(
      buildDbtProjectFilePlannerProjection({
        strategy,
        selectionIntent: { mode: 'workspace', nodeIds: [] },
        workspaceNodeIds: ['source.analytics.raw.orders', 'model.analytics.orders'],
      })
    ).toMatchObject({
      ok: true,
      selection: { mode: 'explicit', nodeIds: ['model.analytics.orders'] },
    });
  });

  it.each([
    {
      reason: 'non-executable source',
      ids: ['source.analytics.raw.orders'],
      visible: ['model.analytics.orders', 'source.analytics.raw.orders'],
    },
    {
      reason: 'unavailable model',
      ids: ['model.analytics.orders'],
      visible: ['source.analytics.raw.orders'],
    },
    { reason: 'explicitly empty selection', ids: [], visible: ['model.analytics.orders'] },
  ])('rejects $reason instead of widening to the workspace', ({ ids, visible }) => {
    const strategy = buildDbtProjectFileExecutionStrategy(buildProjection());
    if (strategy.kind !== 'dbt_project_file_preview') throw new Error('Expected file strategy');
    expect(
      buildDbtProjectFilePlannerProjection({
        strategy,
        selectionIntent: { mode: 'explicit', nodeIds: ids },
        workspaceNodeIds: visible,
      })
    ).toEqual({
      ok: false,
      cause: ids.length
        ? 'explicit_selection_contains_unavailable_or_non_executable_nodes'
        : 'explicit_selection_is_empty',
      invalidNodeIds: ids,
    });
  });

  it('sorts and deduplicates selected unique IDs in persisted provenance', () => {
    const strategy = buildDbtProjectFileExecutionStrategy(buildProjection());
    expect(strategy.kind).toBe('dbt_project_file_preview');
    if (strategy.kind !== 'dbt_project_file_preview') return;

    expect(
      buildDbtProjectFilePreviewProvenance(strategy, [
        'test.analytics.orders_not_null',
        'model.analytics.orders',
        'model.analytics.orders',
      ])
    ).toEqual({
      kind: 'dbt-project-files',
      canvasId: 'analytics-canvas',
      projectRoot: 'analytics',
      contentSetSha256: '1'.repeat(64),
      analysisSha256: '2'.repeat(64),
      dbtVersion: '1.10.0',
      selectedUniqueIds: ['model.analytics.orders', 'test.analytics.orders_not_null'],
      executionTarget: {
        provider: 'server-config',
        adapter: 'postgres',
        targetName: 'development',
        credentialRef: 'vault:dbt/development',
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          connectionId: 'warehouse-development',
          provider: 'postgres',
        },
        resolutionSource: 'environment-default',
      },
    });
  });

  it('invalidates the draft signature when revision, analysis, or target changes', () => {
    const first = buildDbtProjectFileExecutionStrategy(buildProjection());
    const second = buildDbtProjectFileExecutionStrategy(
      buildProjection({ analysisSha256: '3'.repeat(64) })
    );
    expect(first.kind).toBe('dbt_project_file_preview');
    expect(second.kind).toBe('dbt_project_file_preview');
    if (first.kind !== 'dbt_project_file_preview' || second.kind !== 'dbt_project_file_preview') {
      return;
    }

    expect(buildDbtProjectFileExecutionDraftSignature(first, 'planner-signature')).not.toBe(
      buildDbtProjectFileExecutionDraftSignature(second, 'planner-signature')
    );
  });

  it('invalidates the planner draft signature when requested roots change but closure does not', () => {
    const strategy = buildDbtProjectFileExecutionStrategy(
      buildProjection({
        nodes: [
          {
            uniqueId: 'model.analytics.base',
            resourceType: 'model',
            name: 'base',
            packageName: 'analytics',
            originalFilePath: 'models/base.sql',
            materialized: 'view',
            columns: [],
            tags: [],
            visualEditability: { status: 'editable', operations: ['edit-sql'] },
          },
          {
            uniqueId: 'model.analytics.orders',
            resourceType: 'model',
            name: 'orders',
            packageName: 'analytics',
            originalFilePath: 'models/orders.sql',
            materialized: 'table',
            columns: [],
            tags: [],
            visualEditability: { status: 'editable', operations: ['edit-sql'] },
          },
        ],
        edges: [
          {
            id: 'edge.analytics.base.orders',
            sourceUniqueId: 'model.analytics.base',
            targetUniqueId: 'model.analytics.orders',
            relation: 'dependency',
          },
        ],
      })
    );
    expect(strategy.kind).toBe('dbt_project_file_preview');
    if (strategy.kind !== 'dbt_project_file_preview') return;

    const workspaceNodeIds = ['model.analytics.base', 'model.analytics.orders'];
    const downstreamOnly = buildDbtProjectFilePlannerProjection({
      strategy,
      selectionIntent: { mode: 'explicit', nodeIds: ['model.analytics.orders'] },
      workspaceNodeIds,
    });
    const bothRoots = buildDbtProjectFilePlannerProjection({
      strategy,
      selectionIntent: { mode: 'explicit', nodeIds: workspaceNodeIds },
      workspaceNodeIds,
    });

    expect(downstreamOnly.ok).toBe(true);
    expect(bothRoots.ok).toBe(true);
    if (!downstreamOnly.ok || !bothRoots.ok) return;
    expect(downstreamOnly.selection).toEqual(bothRoots.selection);
    expect(downstreamOnly.draftSignature).not.toBe(bothRoots.draftSignature);
  });

  it('rejects persisted provenance from another revision or selection', () => {
    const strategy = buildDbtProjectFileExecutionStrategy(buildProjection());
    expect(strategy.kind).toBe('dbt_project_file_preview');
    if (strategy.kind !== 'dbt_project_file_preview') return;

    const provenance = buildDbtProjectFilePreviewProvenance(strategy, ['model.analytics.orders']);
    expect(
      isDbtProjectFilePreviewProvenanceCurrent(strategy, ['model.analytics.orders'], provenance)
    ).toBe(true);
    expect(
      isDbtProjectFilePreviewProvenanceCurrent(
        { ...strategy, analysisSha256: '3'.repeat(64) },
        ['model.analytics.orders'],
        provenance
      )
    ).toBe(false);
    expect(
      isDbtProjectFilePreviewProvenanceCurrent(strategy, ['model.analytics.other'], provenance)
    ).toBe(false);
  });
});

describe('file-backed CSV seeds', () => {
  const seed = 'seed.analytics.customers';
  const model = 'model.analytics.orders';
  function plan(
    ids: string[] | null,
    onlySeed = false
  ): ReturnType<typeof buildDbtProjectFilePlannerProjection> {
    const orders = buildProjection().nodes[0]!;
    const strategy = buildDbtProjectFileExecutionStrategy(
      buildProjection({
        nodes: [
          {
            ...orders,
            resourceType: 'seed',
            name: 'customers',
            uniqueId: seed,
            originalFilePath: 'seeds/customers.csv',
            materialized: 'seed',
          },
          ...(onlySeed ? [] : [orders]),
        ],
        edges: onlySeed
          ? []
          : [
              {
                id: 'uses-seed',
                sourceUniqueId: seed,
                targetUniqueId: model,
                relation: 'dependency',
              },
            ],
      })
    );
    if (strategy.kind !== 'dbt_project_file_preview') throw new Error('Expected file strategy');
    return buildDbtProjectFilePlannerProjection({
      strategy,
      workspaceNodeIds: onlySeed ? [seed] : [seed, model],
      selectionIntent: ids
        ? { mode: 'explicit', nodeIds: ids }
        : { mode: 'workspace', nodeIds: [] },
    });
  }

  it('only loads CSV data on an explicit request and preserves ordering when selected with a model', () => {
    expect(plan([seed])).toMatchObject({
      ok: true,
      graphSource: { nodes: [{ stepKind: 'DBT_SEED', nodeId: seed }] },
    });
    expect(plan([model, seed])).toMatchObject({
      ok: true,
      graphSource: { nodes: [{ nodeId: model, dependsOn: [seed] }, { nodeId: seed }] },
    });
    expect(plan(null, true)).toMatchObject({ ok: false });
  });

  it('never promotes a CSV dependency or a default workspace to a seed load', () => {
    for (const ids of [[model], null]) {
      expect(plan(ids)).toMatchObject({
        ok: true,
        graphSource: { nodes: [{ nodeId: model, dependsOn: [] }] },
      });
    }
  });
});
