import { describe, expect, it } from 'vitest';

import {
  eligibleDbtFileNodes,
  projectDbtFileExecutionGraph,
  CanvasAuthoringAuthorityBindingSchema,
  DbtProjectGraphProjectionSchema,
} from '../src/index.js';

const FILE_AUTHORITY = {
  schemaVersion: 'canvas-authoring-authority-binding.v1',
  canvasId: 'canvas-dbt-orders',
  authority: {
    kind: 'dbt-project-files',
    projectRoot: 'analytics/orders',
  },
} as const;

const PROJECT_REVISION = {
  projectRoot: 'analytics/orders',
  projectName: 'analytics',
  contentSetSha256: 'a'.repeat(64),
  analyzedAt: '2026-07-13T10:00:00.000Z',
  analyzerVersion: 'dvt-dbt-analyzer.v1',
  dbtVersion: '1.10.0',
} as const;

describe('CanvasAuthoringAuthorityBinding.v1', () => {
  it('accepts exactly one graph-draft authority', () => {
    expect(
      CanvasAuthoringAuthorityBindingSchema.parse({
        schemaVersion: 'canvas-authoring-authority-binding.v1',
        canvasId: 'canvas-graph',
        authority: { kind: 'graph-draft' },
      })
    ).toEqual({
      schemaVersion: 'canvas-authoring-authority-binding.v1',
      canvasId: 'canvas-graph',
      authority: { kind: 'graph-draft' },
    });
  });

  it('accepts a file authority with a workspace-relative project root', () => {
    expect(CanvasAuthoringAuthorityBindingSchema.parse(FILE_AUTHORITY)).toEqual(FILE_AUTHORITY);
  });

  it.each([
    '',
    '/analytics',
    '../analytics',
    'analytics/../other',
    'C:/analytics',
    'analytics\\orders',
  ])('rejects unsafe project root %s', (projectRoot) => {
    expect(
      CanvasAuthoringAuthorityBindingSchema.safeParse({
        ...FILE_AUTHORITY,
        authority: { kind: 'dbt-project-files', projectRoot },
      }).success
    ).toBe(false);
  });

  it('rejects projectRoot on graph-draft authority instead of accepting shadow state', () => {
    expect(
      CanvasAuthoringAuthorityBindingSchema.safeParse({
        schemaVersion: 'canvas-authoring-authority-binding.v1',
        canvasId: 'canvas-graph',
        authority: { kind: 'graph-draft', projectRoot: 'analytics' },
      }).success
    ).toBe(false);
  });
});

const SOURCE_AND_MODEL = [
  {
    uniqueId: 'source.analytics.raw.orders',
    resourceType: 'source',
    name: 'orders',
    identifier: 'orders-physical',
    sourceLocation: { database: 'analytics', schema: 'raw' },
    packageName: 'analytics',
    originalFilePath: 'models/sources.yml',
    sourceName: 'raw',
    sourceIdentity: {
      database: 'analytics',
      connectionName: 'Production PostgreSQL',
      schema: 'raw',
      databaseUser: 'warehouse_reader',
    },
    columns: [{ name: 'order_id', dataType: 'integer' }],
    tags: ['raw'],
    visualEditability: {
      status: 'code_only',
      reasons: ['phase_two_read_only_projection'],
    },
  },
  {
    uniqueId: 'model.analytics.orders',
    resourceType: 'model',
    name: 'orders',
    packageName: 'analytics',
    originalFilePath: 'models/orders.sql',
    materialized: 'table',
    modelAlias: 'orders_history',
    columns: [],
    tags: [],
    visualEditability: {
      status: 'code_only',
      reasons: ['phase_two_read_only_projection'],
    },
  },
];

describe('file command projection', () => {
  const model = 'model.analytics.orders';
  const base = 'model.analytics.base';
  const inline = 'model.analytics.inline';
  const source = 'source.analytics.raw.orders';
  function parent(sourceUniqueId: string, targetUniqueId: string): Record<string, string> {
    return { id: sourceUniqueId, sourceUniqueId, targetUniqueId, relation: 'dependency' };
  }
  const projection = DbtProjectGraphProjectionSchema.parse({
    schemaVersion: 'dbt-project-graph-projection.v1',
    authorityBinding: FILE_AUTHORITY,
    freshness: 'fresh',
    projectRevision: PROJECT_REVISION,
    analysisSha256: 'c'.repeat(64),
    adapterType: 'postgres',
    nodes: [
      { ...SOURCE_AND_MODEL[0], freshnessEnabled: true },
      SOURCE_AND_MODEL[1],
      { ...SOURCE_AND_MODEL[1], uniqueId: base, name: 'base', originalFilePath: 'models/base.sql' },
      {
        ...SOURCE_AND_MODEL[1],
        uniqueId: inline,
        name: 'inline',
        materialized: 'ephemeral',
        originalFilePath: 'models/inline.sql',
      },
      {
        ...SOURCE_AND_MODEL[1],
        uniqueId: 'model.analytics.unrelated',
        name: 'unrelated',
        originalFilePath: 'models/unrelated.sql',
      },
    ],
    edges: [parent(source, base), parent(base, inline), parent(inline, model)],
    diagnostics: [],
    capabilities: { canPreview: false, canRun: false, codeOnlyResourceCount: 5 },
  });
  it('builds just the model closure and passes through ephemeral models', () => {
    const graph = projectDbtFileExecutionGraph(projection, { command: 'build', resourceId: model });
    expect(graph.nodes).toMatchObject([
      { nodeId: base, stepKind: 'DBT_BUILD', dependsOn: [] },
      { nodeId: model, stepKind: 'DBT_BUILD', dependsOn: [base] },
    ]);
  });
  it('limits freshness and docs to one resource without scheduling parents', () => {
    expect(
      projectDbtFileExecutionGraph(projection, { command: 'source freshness', resourceId: source })
        .nodes
    ).toMatchObject([{ nodeId: source, stepKind: 'DBT_SOURCE_FRESHNESS', dependsOn: [] }]);
    expect(
      projectDbtFileExecutionGraph(projection, { command: 'docs generate', resourceId: model })
        .nodes
    ).toMatchObject([{ nodeId: model, stepKind: 'DBT_DOCS', dependsOn: [] }]);
  });
  it.each([
    ['build', source],
    ['build', inline],
    ['docs generate', source],
    ['docs generate', inline],
    ['source freshness', model],
    ['build', 'model.other.wrong'],
  ] as const)('denies invalid command targets %s %s', (command, resourceId) => {
    expect(projectDbtFileExecutionGraph(projection, { command, resourceId }).nodes).toEqual([]);
  });
  it('requires explicit eligibility for freshness', () => {
    const plain = {
      ...projection,
      nodes: projection.nodes.map((node) => ({ ...node, freshnessEnabled: undefined })),
    };
    expect(
      projectDbtFileExecutionGraph(plain, { command: 'source freshness', resourceId: source }).nodes
    ).toEqual([]);
    expect(projectDbtFileExecutionGraph(projection).nodes.map((node) => node.stepKind)).toEqual([
      'DBT_MODEL',
      'DBT_MODEL',
      'DBT_MODEL',
    ]);
  });
});

describe('DbtProjectGraphProjection.v1', () => {
  it('keeps test lineage without materializing the model in an explicit unit-test plan', () => {
    const unit = 'unit_test.analytics.orders.cents';
    const model = 'model.analytics.orders';
    const projection = DbtProjectGraphProjectionSchema.parse({
      schemaVersion: 'dbt-project-graph-projection.v1',
      authorityBinding: FILE_AUTHORITY,
      freshness: 'fresh',
      projectRevision: PROJECT_REVISION,
      analysisSha256: 'b'.repeat(64),
      adapterType: 'postgres',
      nodes: [
        ...SOURCE_AND_MODEL,
        {
          uniqueId: unit,
          resourceType: 'unit_test',
          name: 'cents',
          packageName: 'analytics',
          originalFilePath: 'models/checks.yml',
          columns: [],
          tags: [],
          visualEditability: SOURCE_AND_MODEL[1]!.visualEditability,
          testMetadata: { targetUniqueId: model, inputCount: 1, expectedRowCount: 0 },
        },
      ],
      edges: [
        { id: 'checks', sourceUniqueId: model, targetUniqueId: unit, relation: 'test_target' },
      ],
      diagnostics: [],
      capabilities: { canPreview: false, canRun: false, codeOnlyResourceCount: 3 },
    });
    const graph = projectDbtFileExecutionGraph(projection);
    expect(eligibleDbtFileNodes(graph, []).map((n) => n.nodeId)).toEqual([model]);
    expect(eligibleDbtFileNodes(graph, [unit]).find((n) => n.nodeId === unit)).toMatchObject({
      stepKind: 'DBT_TEST',
      dependsOn: [],
    });
    expect(projection.edges[0]?.sourceUniqueId).toBe(model);
  });
  it('accepts a deterministic read-only source-to-model projection', () => {
    const projection = {
      schemaVersion: 'dbt-project-graph-projection.v1',
      authorityBinding: FILE_AUTHORITY,
      freshness: 'fresh',
      projectRevision: PROJECT_REVISION,
      analysisSha256: 'b'.repeat(64),
      adapterType: 'postgres',
      nodes: SOURCE_AND_MODEL,
      edges: [
        {
          id: 'source.analytics.raw.orders->model.analytics.orders',
          sourceUniqueId: 'source.analytics.raw.orders',
          targetUniqueId: 'model.analytics.orders',
          relation: 'dependency',
        },
      ],
      diagnostics: [],
      executionTarget: {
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
      },
      capabilities: {
        canPreview: true,
        canRun: true,
        codeOnlyResourceCount: 2,
      },
    } as const;

    expect(DbtProjectGraphProjectionSchema.parse(projection)).toEqual(projection);
    const sourceNode = projection.nodes[0];
    expect(
      DbtProjectGraphProjectionSchema.safeParse({
        ...projection,
        nodes: [
          {
            ...sourceNode,
            sourceIdentity: {
              database: 'analytics',
              connectionName: 'Production PostgreSQL',
              schema: 'raw',
              credentialRef: 'postgres:must-not-leak',
            },
          },
          ...projection.nodes.slice(1),
        ],
      }).success
    ).toBe(false);
  });

  it('accepts invalid analysis without pretending it is executable', () => {
    const result = DbtProjectGraphProjectionSchema.parse({
      schemaVersion: 'dbt-project-graph-projection.v1',
      authorityBinding: FILE_AUTHORITY,
      freshness: 'invalid',
      projectRevision: PROJECT_REVISION,
      analysisSha256: 'c'.repeat(64),
      nodes: [],
      edges: [],
      diagnostics: [
        {
          code: 'dbt_project_invalid',
          severity: 'error',
          message: 'Model references a missing source.',
          path: 'models/orders.sql',
        },
      ],
      capabilities: {
        canPreview: false,
        canRun: false,
        codeOnlyResourceCount: 0,
      },
    });

    expect(result.freshness).toBe('invalid');
    expect(result.capabilities.canRun).toBe(false);
  });

  it('rejects duplicate dbt unique ids', () => {
    const node = {
      uniqueId: 'model.analytics.orders',
      resourceType: 'model',
      name: 'orders',
      packageName: 'analytics',
      columns: [],
      tags: [],
      visualEditability: {
        status: 'code_only',
        reasons: ['phase_two_read_only_projection'],
      },
    } as const;

    expect(
      DbtProjectGraphProjectionSchema.safeParse({
        schemaVersion: 'dbt-project-graph-projection.v1',
        authorityBinding: FILE_AUTHORITY,
        freshness: 'fresh',
        projectRevision: PROJECT_REVISION,
        analysisSha256: 'd'.repeat(64),
        nodes: [node, node],
        edges: [],
        diagnostics: [],
        capabilities: { canPreview: true, canRun: true, codeOnlyResourceCount: 2 },
      }).success
    ).toBe(false);
  });

  it('rejects edges whose endpoints are absent from the projection', () => {
    expect(
      DbtProjectGraphProjectionSchema.safeParse({
        schemaVersion: 'dbt-project-graph-projection.v1',
        authorityBinding: FILE_AUTHORITY,
        freshness: 'fresh',
        projectRevision: PROJECT_REVISION,
        analysisSha256: 'e'.repeat(64),
        nodes: [],
        edges: [
          {
            id: 'missing->also-missing',
            sourceUniqueId: 'model.analytics.missing',
            targetUniqueId: 'model.analytics.also_missing',
            relation: 'dependency',
          },
        ],
        diagnostics: [],
        capabilities: { canPreview: true, canRun: true, codeOnlyResourceCount: 0 },
      }).success
    ).toBe(false);
  });

  it('rejects executable capabilities for invalid or unavailable projections', () => {
    expect(
      DbtProjectGraphProjectionSchema.safeParse({
        schemaVersion: 'dbt-project-graph-projection.v1',
        authorityBinding: FILE_AUTHORITY,
        freshness: 'unavailable',
        projectRevision: PROJECT_REVISION,
        analysisSha256: 'f'.repeat(64),
        nodes: [],
        edges: [],
        diagnostics: [],
        capabilities: { canPreview: true, canRun: true, codeOnlyResourceCount: 0 },
      }).success
    ).toBe(false);
  });
});
