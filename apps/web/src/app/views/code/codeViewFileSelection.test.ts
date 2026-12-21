import { describe, expect, it } from 'vitest';

import { mockGraphDraftAuthoringAuthority } from '../../../testing/workspacePortDoubles';
import type { WorkspaceFileEntry } from '../../ports/workspace';
import {
  deriveCodeGraphFilePaths,
  hasCodeWorkspaceFilePath,
  hasCodeWorkspaceFiles,
  resolveGraphScopedCodeWorkspaceFileTree,
  resolveInitialCodeFilePath,
  resolveInitialDbtProjectFilePath,
  resolveDbtProjectWorkspaceFilePath,
  resolveProjectRootScopedCodeWorkspaceFileTree,
} from './codeViewFileSelection';

describe('codeViewFileSelection', () => {
  it.each([false, true])(
    'exempts only valid file-model references from graph file ownership (malformed=%s)',
    (malformed) => {
      const reference = {
        schemaVersion: 'workspace-dbt-model-reference.v1',
        canvasId: 'file-owner',
        uniqueId: 'model.demo.clientes',
        relationId: 'reference-relation',
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          provider: 'postgres',
          connectionId: 'warehouse',
        },
        fields: [{ fieldId: 'client-field', name: 'client_id', dataType: 'text', nullable: true }],
      };
      const paths = deriveCodeGraphFilePaths({
        authoringAuthority: mockGraphDraftAuthoringAuthority,
        nodes: [
          {
            id: 'placed-model',
            name: 'clientes',
            type: 'MODEL',
            package: 'dbt',
            path: 'models/clientes.sql',
            tags: [],
            status: 'idle',
            dependencies: [],
            metadata: { dbtModelReference: malformed ? { ...reference, fields: [] } : reference },
          },
        ],
        edges: [],
      });
      if (malformed) {
        expect(paths.has('models/clientes.sql')).toBe(true);
        expect(paths.has('dbt_project.yml')).toBe(true);
      } else {
        expect([...paths]).toEqual([]);
      }
    }
  );

  it.each([
    ['.', 'models/orders.sql', 'models/orders.sql'],
    ['analytics/dbt', 'models/orders.sql', 'analytics/dbt/models/orders.sql'],
    ['models', 'models/orders.sql', 'models/models/orders.sql'],
    ['analytics/dbt/', './models/orders.sql', 'analytics/dbt/models/orders.sql'],
  ])('qualifies a project-relative resource path (%s, %s)', (root, path, expected) => {
    expect(resolveDbtProjectWorkspaceFilePath(root, path)).toBe(expected);
  });

  it.each([
    { name: ' OrderItems / v2 ', expected: 'order_items_v2' },
    { name: 'Métric 名', expected: 'm_tric' },
    { name: ' ___ !!! ', expected: 'Model-ID' },
  ])(
    'scopes generated dbt files for $name while retaining explicit and native paths',
    ({ name, expected }) => {
      const dbtNode = {
        id: 'Model-ID',
        name,
        type: 'MODEL' as const,
        package: 'dbt',
        path: 'models/authored.sql',
        tags: [],
        status: 'idle' as const,
        dependencies: [],
      };
      const paths = deriveCodeGraphFilePaths({
        authoringAuthority: mockGraphDraftAuthoringAuthority,
        nodes: [dbtNode, { ...dbtNode, id: 'Native-ID', package: 'dvt', path: '' }],
        edges: [],
      });
      expect([...paths]).toEqual([
        'models/authored.sql',
        `models/${expected}.sql`,
        'models/Native-ID.sql',
        'dbt_project.yml',
        'models/schema.yml',
      ]);
    }
  );

  it('scopes file-backed Code to one dbt project root and prefers the requested resource path', () => {
    const tree: WorkspaceFileEntry[] = [
      {
        path: 'analytics',
        name: 'analytics',
        kind: 'directory',
        children: [
          {
            path: 'analytics/dbt',
            name: 'dbt',
            kind: 'directory',
            children: [
              {
                path: 'analytics/dbt/dbt_project.yml',
                name: 'dbt_project.yml',
                kind: 'file',
              },
              {
                path: 'analytics/dbt/models/orders.sql',
                name: 'orders.sql',
                kind: 'file',
              },
            ],
          },
          {
            path: 'analytics/other.sql',
            name: 'other.sql',
            kind: 'file',
          },
        ],
      },
    ];

    const scopedTree = resolveProjectRootScopedCodeWorkspaceFileTree(tree, 'analytics/dbt');

    expect(hasCodeWorkspaceFilePath(scopedTree, 'analytics/dbt/models/orders.sql')).toBe(true);
    expect(hasCodeWorkspaceFilePath(scopedTree, 'analytics/other.sql')).toBe(false);
    expect(
      resolveInitialDbtProjectFilePath(scopedTree, {
        projectRoot: 'analytics/dbt',
        preferredPath: 'models/orders.sql',
      })
    ).toBe('analytics/dbt/models/orders.sql');
  });

  it('preserves an authorized workspace preference when a project-relative namesake also exists', () => {
    const tree: WorkspaceFileEntry[] = [
      { path: 'models/dbt_project.yml', name: 'dbt_project.yml', kind: 'file' },
      { path: 'models/orders.sql', name: 'orders.sql', kind: 'file' },
      { path: 'models/models/orders.sql', name: 'orders.sql', kind: 'file' },
    ];

    expect(
      resolveInitialDbtProjectFilePath(tree, {
        projectRoot: 'models',
        preferredPath: 'models/orders.sql',
      })
    ).toBe('models/orders.sql');
  });

  it('opens dbt_project.yml when a file-backed resource has no original path', () => {
    const tree: WorkspaceFileEntry[] = [
      { path: 'dbt_project.yml', name: 'dbt_project.yml', kind: 'file' },
      { path: 'models/orders.sql', name: 'orders.sql', kind: 'file' },
    ];

    expect(
      resolveInitialDbtProjectFilePath(resolveProjectRootScopedCodeWorkspaceFileTree(tree, '.'), {
        projectRoot: '.',
      })
    ).toBe('dbt_project.yml');
  });

  it('selects the first reachable file from a nested workspace tree', () => {
    const tree: WorkspaceFileEntry[] = [
      {
        path: 'models',
        name: 'models',
        kind: 'directory',
        children: [
          {
            path: 'models/staging',
            name: 'staging',
            kind: 'directory',
            children: [
              {
                path: 'models/staging/stg_orders.sql',
                name: 'stg_orders.sql',
                kind: 'file',
              },
            ],
          },
          {
            path: 'models/marts/orders.sql',
            name: 'orders.sql',
            kind: 'file',
          },
        ],
      },
    ];

    expect(resolveInitialCodeFilePath(tree)).toBe('models/staging/stg_orders.sql');
    expect(hasCodeWorkspaceFiles(tree)).toBe(true);
  });

  it('prefers the graph workflow artifact over project config files', () => {
    const tree: WorkspaceFileEntry[] = [
      {
        path: 'dbt_project.yml',
        name: 'dbt_project.yml',
        kind: 'file',
      },
      {
        path: 'models',
        name: 'models',
        kind: 'directory',
        children: [
          {
            path: 'models/dvt-transform-1.sql',
            name: 'dvt-transform-1.sql',
            kind: 'file',
          },
        ],
      },
      {
        path: 'pipelines',
        name: 'pipelines',
        kind: 'directory',
        children: [
          {
            path: 'pipelines/project-transformation-preview.yaml',
            name: 'project-transformation-preview.yaml',
            kind: 'file',
          },
        ],
      },
    ];

    expect(resolveInitialCodeFilePath(tree)).toBe('pipelines/project-transformation-preview.yaml');
  });

  it('prefers graph model code over dbt project configuration when no workflow artifact exists', () => {
    const tree: WorkspaceFileEntry[] = [
      {
        path: 'dbt_project.yml',
        name: 'dbt_project.yml',
        kind: 'file',
      },
      {
        path: 'models',
        name: 'models',
        kind: 'directory',
        children: [
          {
            path: 'models/payments_model.sql',
            name: 'payments_model.sql',
            kind: 'file',
          },
          {
            path: 'models/schema.yml',
            name: 'schema.yml',
            kind: 'file',
          },
        ],
      },
    ];

    expect(resolveInitialCodeFilePath(tree)).toBe('models/payments_model.sql');
  });

  it('keeps directory-only trees out of the editable Code route', () => {
    const tree: WorkspaceFileEntry[] = [
      {
        path: 'models',
        name: 'models',
        kind: 'directory',
        children: [{ path: 'models/empty', name: 'empty', kind: 'directory' }],
      },
    ];

    expect(resolveInitialCodeFilePath(tree)).toBeUndefined();
    expect(hasCodeWorkspaceFiles(tree)).toBe(false);
  });

  it('derives dbt model files from the current graph node name instead of the stale node id', () => {
    const filePaths = deriveCodeGraphFilePaths({
      authoringAuthority: mockGraphDraftAuthoringAuthority,
      nodes: [
        {
          id: 'orders_model',
          name: 'payments model',
          type: 'MODEL',
          package: 'dbt',
          path: '',
          tags: ['model'],
          status: 'idle',
          dependencies: ['warehouse_payments'],
        },
      ],
      edges: [],
    });

    expect([...filePaths]).toContain('models/payments_model.sql');
    expect([...filePaths]).not.toContain('models/orders_model.sql');
    expect([...filePaths]).toContain('dbt_project.yml');
    expect([...filePaths]).toContain('models/schema.yml');
  });

  it('keeps the logical SQL file visible with an old path, new title and matching schema', () => {
    const entries = [
      'orders_model.sql',
      'payments_model.sql',
      'payments_overview.sql',
      'schema.yml',
    ].map((name) => ({ kind: 'file' as const, name, path: `models/${name}` }));
    const tree = resolveGraphScopedCodeWorkspaceFileTree({
      entries,
      graph: {
        authoringAuthority: mockGraphDraftAuthoringAuthority,
        nodes: [
          {
            id: 'orders_model',
            name: 'Payments overview',
            type: 'MODEL',
            package: 'dbt',
            path: 'models/orders_model.sql',
            tags: [],
            status: 'idle',
            dependencies: [],
            metadata: { dbt: { modelName: 'payments_model', alias: 'current_payments' } },
          },
        ],
        edges: [],
      },
    });
    expect(hasCodeWorkspaceFilePath(tree, 'models/schema.yml')).toBe(true);
    expect(hasCodeWorkspaceFilePath(tree, 'models/payments_model.sql')).toBe(true);
    expect(hasCodeWorkspaceFilePath(tree, 'models/payments_overview.sql')).toBe(false);
  });

  it('filters stale dbt files when the active graph is a Transformation canvas', () => {
    const tree: WorkspaceFileEntry[] = [
      {
        path: 'dbt_project.yml',
        name: 'dbt_project.yml',
        kind: 'file',
      },
      {
        path: 'models',
        name: 'models',
        kind: 'directory',
        children: [
          {
            path: 'models/dvt-transform-1.sql',
            name: 'dvt-transform-1.sql',
            kind: 'file',
          },
          {
            path: 'models/payments_model.sql',
            name: 'payments_model.sql',
            kind: 'file',
          },
          {
            path: 'models/sources',
            name: 'sources',
            kind: 'directory',
            children: [
              {
                path: 'models/sources/src_raw.yml',
                name: 'src_raw.yml',
                kind: 'file',
              },
            ],
          },
        ],
      },
      {
        path: 'pipelines',
        name: 'pipelines',
        kind: 'directory',
        children: [
          {
            path: 'pipelines/project-transformation-preview.yaml',
            name: 'project-transformation-preview.yaml',
            kind: 'file',
          },
        ],
      },
    ];

    const scopedTree = resolveGraphScopedCodeWorkspaceFileTree({
      entries: tree,
      graph: {
        authoringAuthority: mockGraphDraftAuthoringAuthority,
        nodes: [
          {
            id: 'dvt-transform-1',
            name: 'Transform 1',
            type: 'MODEL',
            package: 'dvt',
            path: '',
            tags: ['authoring'],
            status: 'idle',
            dependencies: ['source-1'],
          },
          {
            id: 'src_local_postgres_dvt_raw_orders',
            name: 'src_local_postgres_dvt_raw_orders',
            type: 'SOURCE',
            package: 'dvt.warehouse-source',
            path: 'models/sources/src_raw.yml',
            tags: ['source'],
            status: 'idle',
            dependencies: [],
          },
        ],
        edges: [],
      },
    });

    expect(hasCodeWorkspaceFilePath(scopedTree, 'models/dvt-transform-1.sql')).toBe(true);
    expect(hasCodeWorkspaceFilePath(scopedTree, 'models/sources/src_raw.yml')).toBe(true);
    expect(hasCodeWorkspaceFilePath(scopedTree, 'models/payments_model.sql')).toBe(false);
    expect(hasCodeWorkspaceFilePath(scopedTree, 'dbt_project.yml')).toBe(false);
    expect(resolveInitialCodeFilePath(scopedTree)).toBe(
      'pipelines/project-transformation-preview.yaml'
    );
  });

  it('falls back to the full tree when graph scope has no matching workspace files yet', () => {
    const tree: WorkspaceFileEntry[] = [
      {
        path: 'README.md',
        name: 'README.md',
        kind: 'file',
      },
    ];

    const scopedTree = resolveGraphScopedCodeWorkspaceFileTree({
      entries: tree,
      graph: {
        authoringAuthority: mockGraphDraftAuthoringAuthority,
        nodes: [
          {
            id: 'model-orders',
            name: 'Orders',
            type: 'MODEL',
            package: 'dvt',
            path: 'models/analytics/model_orders.sql',
            tags: [],
            status: 'idle',
            dependencies: [],
          },
        ],
        edges: [],
      },
    });

    expect(scopedTree).toEqual(tree);
    expect(resolveInitialCodeFilePath(scopedTree)).toBe('README.md');
  });
});
