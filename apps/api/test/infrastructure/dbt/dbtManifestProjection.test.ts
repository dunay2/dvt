import { describe, expect, it } from 'vitest';

import { projectDbtManifest } from '../../../src/infrastructure/dbt/dbtManifestProjection.js';

describe('projectDbtManifest', () => {
  it.each([
    ['python', 'models/orders.py'],
    ['python', 'models/orders.sql'],
    [undefined, 'models/orders.PY'],
  ])('never presents %s content at %s as compiled SQL', (language, original_file_path) => {
    const model = {
      resource_type: 'model',
      name: 'orders',
      package_name: 'demo',
      unique_id: 'model.demo.orders',
      fqn: ['demo', 'orders'],
      language,
      original_file_path,
      compiled_code: 'def model(dbt, session): pass',
    };
    const manifest = {
      metadata: { dbt_version: '1.12.8', project_name: 'demo' },
      nodes: { orders: model },
      sources: {},
    };
    const projected = projectDbtManifest(manifest, 'compile');
    expect(projected.resources).toMatchObject([
      { uniqueId: model.unique_id, originalFilePath: original_file_path },
    ]);
    expect(JSON.stringify(projected)).not.toContain('def model');
  });

  it('keeps a native analysis outside the graph and only reads compiled SQL when requested', () => {
    const file = {
      resource_type: 'analysis',
      name: 'review',
      package_name: 'analytics',
      unique_id: 'analysis.analytics.review',
      original_file_path: 'analyses\\review.sql',
      depends_on: { nodes: ['model.analytics.orders'] },
      fqn: ['analytics', 'analysis', 'review'],
      compiled_code: 'select 42',
      compiled: true,
    };
    const manifest = {
      metadata: { dbt_version: '1.12.8', project_name: 'analytics' },
      nodes: { [file.unique_id]: file },
      sources: {},
    };
    const parsed = projectDbtManifest(manifest);
    expect(parsed.resources).toEqual([]);
    expect(parsed.dependencies).toEqual([]);
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.analysisFiles).toEqual([
      {
        uniqueId: file.unique_id,
        resourceType: 'analysis',
        packageName: 'analytics',
        name: 'review',
        originalFilePath: 'analyses/review.sql',
        fqn: file.fqn,
        dependencyUniqueIds: ['model.analytics.orders'],
      },
    ]);
    expect(projectDbtManifest(manifest, 'compile').analysisFiles?.[0]?.compiledSql).toBe(
      'select 42'
    );
    const foreign = {
      ...file,
      package_name: 'other',
      unique_id: 'analysis.other.review',
      fqn: ['other', 'analysis', 'review'],
    };
    const excluded = projectDbtManifest({ ...manifest, nodes: { [foreign.unique_id]: foreign } });
    expect(excluded.analysisFiles ?? []).toEqual([]);
  });

  it.each([
    ['placed_at', { warn_after: { count: 1, period: 'hour' } }, true],
    ['placed_at', { error_after: { count: 2, period: 'day' } }, true],
    ['placed_at', { error_after: { count: -1, period: 'hour' } }, false],
    ['placed_at', { error_after: { count: 1, period: 'month' } }, false],
    ['placed_at', { error_after: null, warn_after: null }, false],
    ['', { warn_after: { count: 1, period: 'minute' } }, false],
  ] as const)('projects only freshness eligibility for %s and %j', (field, freshness, eligible) => {
    const id = 'source.analytics.raw.orders';
    const projection = projectDbtManifest({
      metadata: { dbt_version: '1.12.8', project_name: 'analytics' },
      nodes: {},
      sources: {
        [id]: {
          unique_id: id,
          resource_type: 'source',
          name: 'orders',
          schema: 'raw',
          source_name: 'raw',
          package_name: 'analytics',
          identifier: 'physical_orders',
          original_file_path: 'models/sources.yml',
          loaded_at_field: field,
          freshness,
        },
      },
    });
    const target = projection.resources.find((resource) => resource.uniqueId === id);
    expect(target?.freshnessEnabled).toBe(eligible ? true : undefined);
    expect(JSON.stringify(target)).not.toContain('placed_at');
  });
  it('keeps unit identities, model edges and fixture counts without fixture rows', () => {
    const id = 'unit_test.demo.amounts.cents_from_price';
    const target = 'model.demo.amounts';
    const projection = projectDbtManifest({
      metadata: { dbt_version: '1.12.8', project_name: 'demo' },
      nodes: {
        [target]: {
          unique_id: target,
          resource_type: 'model',
          name: 'amounts',
          package_name: 'demo',
          original_file_path: 'models/amounts.sql',
        },
      },
      sources: {},
      unit_tests: {
        [id]: {
          unique_id: id,
          resource_type: 'unit_test',
          name: 'cents_from_price',
          model: 'amounts',
          package_name: 'demo',
          original_file_path: 'models\\amounts.yml',
          fqn: ['demo', 'amounts', 'cents_from_price'],
          depends_on: { nodes: [target] },
          given: [{ input: "source('raw','orders')", rows: [{ amount: 'private-value' }] }],
          expect: { rows: [{ cents: 1000 }, { cents: 1250 }] },
        },
      },
    });
    expect(projection.resources.find((r) => r.uniqueId === id)).toMatchObject({
      resourceType: 'unit_test',
      originalFilePath: 'models/amounts.yml',
      testMetadata: { targetUniqueId: target, inputCount: 1, expectedRowCount: 2 },
    });
    expect(projection.identities.map((i) => i.uniqueId)).toContain(id);
    expect(projection.dependencies).toContainEqual({
      sourceUniqueId: target,
      targetUniqueId: id,
      relation: 'test_target',
    });
    expect(JSON.stringify(projection)).not.toContain('private-value');
  });
  it('exposes invalid parameter metadata on its model while keeping its siblings available', () => {
    const model = { resource_type: 'model', name: 'orders', package_name: 'demo' };
    const manifest = projectDbtManifest({
      metadata: { dbt_version: '1.11.11', project_name: 'demo' },
      nodes: {
        first: {
          ...model,
          unique_id: 'model.demo.orders',
          config: { meta: { dvt: { run_parameters: 'invalid' } } },
        },
        second: { ...model, name: 'customers', unique_id: 'model.demo.customers' },
      },
      sources: {},
    });
    expect(manifest.resources.find((item) => item.name === 'orders')?.runParameterError).toBe(
      'invalid_declaration'
    );
    expect(
      manifest.resources.find((item) => item.name === 'customers')?.runParameterError
    ).toBeUndefined();
  });
  describe('mixed dbt graph', () => {
    const mixedResources = {
      'model.analytics.orders': {
        unique_id: 'model.analytics.orders',
        resource_type: 'model',
        name: 'orders',
        package_name: 'analytics',
        original_file_path: 'models\\orders.sql',
        patch_path: 'analytics://models/schema.yml',
        description: 'Curated customer orders',
        config: {
          meta: {
            dvt: {
              run_parameters: [
                { name: 'minimum_amount', type: 'integer', enabledBy: 'apply_minimum' },
              ],
            },
          },
        },
        depends_on: {
          nodes: ['source.analytics.raw.orders'],
          macros: ['macro.analytics.normalize_order'],
        },
        columns: {},
        tags: [],
      },
      'analysis.analytics.audit': {
        unique_id: 'analysis.analytics.audit',
        resource_type: 'analysis',
        name: 'audit',
        package_name: 'analytics',
        depends_on: { nodes: ['model.analytics.orders'] },
      },
      'model.dbt_utils.orders': {
        unique_id: 'model.dbt_utils.orders',
        resource_type: 'model',
        name: 'orders',
        package_name: 'dbt_utils',
        original_file_path: 'models/orders.sql',
        patch_path: 'dbt_utils://models/schema.yml',
        depends_on: { nodes: [] },
        columns: {},
        tags: [],
      },
    };
    const projection = projectDbtManifest({
      metadata: {
        dbt_version: '1.10.0',
        adapter_type: 'postgres',
        project_name: 'analytics',
      },
      nodes: mixedResources,
      sources: {
        'source.analytics.raw.orders': {
          unique_id: 'source.analytics.raw.orders',
          resource_type: 'source',
          name: 'orders',
          identifier: 'orders-physical',
          source_name: 'raw',
          package_name: 'analytics',
          database: 'analytics',
          schema: 'raw',
          meta: {
            dvt_source_identity: {
              connection_id: 'warehouse-prod',
              database_user: 'warehouse_reader',
            },
          },
          original_file_path: 'models\\sources\\src_raw.yml',
          depends_on: { nodes: [] },
          columns: {},
          tags: [],
        },
      },
      exposures: {},
      metrics: {},
      macros: {
        'macro.analytics.normalize_order': {
          unique_id: 'macro.analytics.normalize_order',
          resource_type: 'macro',
          name: 'normalize_order',
          package_name: 'analytics',
          original_file_path: 'macros\\normalize_order.sql',
          depends_on: { macros: [] },
        },
      },
    });

    it('projects supported resources including declared source identity', () => {
      expect(projection.resources.map((resource) => resource.uniqueId)).toEqual(
        ['model.dbt_utils.orders', 'model.analytics.orders', 'source.analytics.raw.orders'].sort()
      );
      expect(projection.adapterType).toBe('postgres');
      expect(projection.projectName).toBe('analytics');
      expect(projection.resources).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            uniqueId: 'model.analytics.orders',
            originalFilePath: 'models/orders.sql',
            descriptionFilePath: 'models/schema.yml',
            description: 'Curated customer orders',
            runParameters: [
              { name: 'minimum_amount', type: 'integer', enabledBy: 'apply_minimum' },
            ],
          }),
          expect.objectContaining({
            uniqueId: 'source.analytics.raw.orders',
            identifier: 'orders-physical',
            originalFilePath: 'models/sources/src_raw.yml',
            descriptionFilePath: 'models/sources/src_raw.yml',
            sourceTableDeclaration: {
              uniqueId: 'source.analytics.raw.orders',
              filePath: 'models/sources/src_raw.yml',
              sourceName: 'raw',
              tableName: 'orders',
              database: 'analytics',
              schema: 'raw',
              identifier: 'orders-physical',
            },
            sourceIdentityRef: {
              database: 'analytics',
              connectionId: 'warehouse-prod',
              schema: 'raw',
              databaseUser: 'warehouse_reader',
            },
          }),
        ])
      );
      expect(
        projection.resources.find((resource) => resource.uniqueId === 'model.dbt_utils.orders')
      ).not.toHaveProperty('descriptionFilePath');
    });
    it('relates models to their physical inputs and macros', () => {
      expect(projection.dependencies).toEqual([
        {
          sourceUniqueId: 'source.analytics.raw.orders',
          targetUniqueId: 'model.analytics.orders',
          relation: 'dependency',
        },
      ]);
      expect(projection.identities).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            uniqueId: 'model.analytics.orders',
            dependencyUniqueIds: ['source.analytics.raw.orders'],
            macroUniqueIds: ['macro.analytics.normalize_order'],
          }),
          expect.objectContaining({
            uniqueId: 'macro.analytics.normalize_order',
            resourceType: 'macro',
            originalFilePath: 'macros/normalize_order.sql',
          }),
        ])
      );
      expect(projection.identities.map((identity) => identity.uniqueId)).toEqual(
        [...projection.identities.map((identity) => identity.uniqueId)].sort()
      );
    });
    it('reports unsupported graph resources', () => {
      expect(projection.diagnostics).toContainEqual({
        code: 'dbt_resource_not_projected',
        severity: 'warning',
        message:
          'analysis.analytics.audit uses unsupported dbt resource type analysis and is not represented on the Canvas.',
      });
    });
  });

  it('rejects malformed supported graph resources', () => {
    expect(() =>
      projectDbtManifest({
        metadata: { dbt_version: '1.10.0', project_name: 'analytics' },
        nodes: {
          'model.analytics.orders': {
            unique_id: 'model.analytics.orders',
            resource_type: 'model',
          },
        },
        sources: {},
      })
    ).toThrow('dbt parse produced a malformed graph resource.');
  });

  it('preserves empty DBT resource descriptions as exact editable baselines', () => {
    const projection = projectDbtManifest({
      metadata: { dbt_version: '1.10.0', project_name: 'analytics' },
      nodes: {
        'model.analytics.empty_description': {
          unique_id: 'model.analytics.empty_description',
          resource_type: 'model',
          name: 'empty_description',
          package_name: 'analytics',
          patch_path: 'analytics://models/schema.yml',
          description: '',
          depends_on: { nodes: [] },
          columns: {},
          tags: [],
        },
        'model.analytics.whitespace_description': {
          unique_id: 'model.analytics.whitespace_description',
          resource_type: 'model',
          name: 'whitespace_description',
          package_name: 'analytics',
          patch_path: 'analytics://models/schema.yml',
          description: '  ',
          depends_on: { nodes: [] },
          columns: {},
          tags: [],
        },
      },
      sources: {},
    });

    expect(
      projection.resources.find(
        (resource) => resource.uniqueId === 'model.analytics.empty_description'
      )?.description
    ).toBe('');
    expect(
      projection.resources.find(
        (resource) => resource.uniqueId === 'model.analytics.whitespace_description'
      )?.description
    ).toBe('  ');
  });
});
