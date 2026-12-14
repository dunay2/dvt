import { describe, expect, it } from 'vitest';

import { projectDbtManifest } from '../../../src/infrastructure/dbt/dbtManifestProjection.js';
import { projectDbtSemanticRegions } from '../../../src/infrastructure/dbt/dbtSemanticRegionProjection.js';

const identities = [
  {
    uniqueId: 'model.analytics.orders',
    resourceType: 'model' as const,
    name: 'orders',
    packageName: 'analytics',
    originalFilePath: 'models/orders.sql',
    dependencyUniqueIds: ['model.analytics.customers', 'source.analytics.raw.orders'],
    macroUniqueIds: [],
  },
  {
    uniqueId: 'model.analytics.customers',
    resourceType: 'model' as const,
    name: 'customers',
    packageName: 'analytics',
    originalFilePath: 'models/customers.sql',
    dependencyUniqueIds: [],
    macroUniqueIds: [],
  },
  {
    uniqueId: 'source.analytics.raw.orders',
    resourceType: 'source' as const,
    name: 'orders',
    sourceName: 'raw',
    packageName: 'analytics',
    originalFilePath: 'models/sources.yml',
    dependencyUniqueIds: [],
    macroUniqueIds: [],
  },
] as const;

describe('projectDbtSemanticRegions', () => {
  it('projects manifest-confirmed ref and source calls with UTF-8 byte ranges', () => {
    const content =
      "select 'á' as marker from {{ ref('customers') }} join {{ source('raw', 'orders') }}";

    const result = projectDbtSemanticRegions({
      identities,
      files: [{ path: 'models/orders.sql', content }],
    });

    expect(result.regions).toEqual([
      expect.objectContaining({
        ownerUniqueIds: ['model.analytics.orders'],
        kind: 'ref',
        classification: 'supported',
        targetUniqueId: 'model.analytics.customers',
        range: {
          startByte: Buffer.byteLength("select 'á' as marker from ", 'utf8'),
          endByte: Buffer.byteLength("select 'á' as marker from {{ ref('customers') }}", 'utf8'),
        },
      }),
      expect.objectContaining({
        ownerUniqueIds: ['model.analytics.orders'],
        kind: 'source',
        classification: 'supported',
        targetUniqueId: 'source.analytics.raw.orders',
      }),
    ]);
    expect(result.diagnostics).toEqual([]);
  });

  it('resolves both refs and a homonymous source using only native edges, without editing SQL', () => {
    const report = 'model.analytics.ventas_por_cliente';
    const orders = 'model.analytics.pedidos';
    const clients = 'model.analytics.clientes';
    const source = 'source.analytics.raw.pedidos';
    const path = 'models/ventas_por_cliente.sql';
    const content = [
      "select * from {{ ref('clientes') }} c",
      "join {{ ref('pedidos') }} p using (cliente_id)",
      "join {{ source('raw','pedidos') }} s using (pedido_id)",
    ].join('\n');
    const file = Object.freeze({ path, content });
    const model = { resource_type: 'model', package_name: 'analytics' };
    const manifest = projectDbtManifest({
      metadata: { dbt_version: '1.12.8', project_name: 'analytics' },
      nodes: {
        [report]: {
          ...model,
          unique_id: report,
          name: 'ventas_por_cliente',
          original_file_path: path,
          depends_on: { nodes: [orders, clients, source, orders] },
        },
        [clients]: { ...model, unique_id: clients, name: 'clientes' },
        [orders]: { ...model, unique_id: orders, name: 'pedidos' },
      },
      sources: {
        [source]: {
          resource_type: 'source',
          package_name: 'analytics',
          unique_id: source,
          source_name: 'raw',
          name: 'pedidos',
        },
      },
    });
    const result = projectDbtSemanticRegions({ identities: manifest.identities, files: [file] });
    expect(result.regions).toMatchObject([
      { kind: 'ref', targetUniqueId: clients },
      { kind: 'ref', targetUniqueId: orders },
      { kind: 'source', targetUniqueId: source },
    ]);
    expect(result.diagnostics).toEqual([]);
    expect(manifest.dependencies).toEqual(
      [clients, orders, source].map((sourceUniqueId) => ({
        sourceUniqueId,
        targetUniqueId: report,
        relation: 'dependency',
      }))
    );
    expect(file.content).toBe(content);
  });

  it.each(['source', 'test', 'macro'] as const)(
    'never binds a ref to a %s with the requested name',
    (resourceType) => {
      const dependency = {
        ...identities[2],
        resourceType,
        uniqueId: `${resourceType}.analytics.orders`,
      };
      const owner = { ...identities[0], dependencyUniqueIds: [dependency.uniqueId] };
      const result = projectDbtSemanticRegions({
        identities: [owner, dependency],
        files: [
          {
            path: owner.originalFilePath,
            content: "select * from {{ ref('analytics','orders') }}",
          },
        ],
      });
      expect(result.regions).toMatchObject([
        { classification: 'code_only', reasonCode: 'dbt_ref_not_manifest_confirmed' },
      ]);
      expect(result.regions[0]).not.toHaveProperty('targetUniqueId');
    }
  );

  it.each(['seed', 'snapshot'] as const)('recognizes a referenced %s', (resourceType) => {
    const dependency = {
      ...identities[1],
      resourceType,
      uniqueId: `${resourceType}.analytics.customers`,
    };
    const owner = { ...identities[0], dependencyUniqueIds: [dependency.uniqueId] };
    const result = projectDbtSemanticRegions({
      identities: [owner, dependency],
      files: [{ path: owner.originalFilePath, content: "select * from {{ ref('customers') }}" }],
    });
    expect(result.regions).toMatchObject([
      { classification: 'supported', targetUniqueId: dependency.uniqueId },
    ]);
  });

  it('preserves ambiguous, mixed and unsupported Jinja as code-only evidence', () => {
    const content = [
      '{{ ref(variable_model) }}',
      "{{ ref('missing') }}",
      '{% if execute %}',
      '{# keep this comment #}',
    ].join('\n');

    const result = projectDbtSemanticRegions({
      identities,
      files: [{ path: 'models/orders.sql', content }],
    });

    expect(
      result.regions.map((region) => ({
        kind: region.kind,
        classification: region.classification,
        ...('reasonCode' in region ? { reasonCode: region.reasonCode } : {}),
      }))
    ).toEqual([
      { kind: 'jinja', classification: 'code_only', reasonCode: 'dbt_jinja_dynamic_argument' },
      { kind: 'ref', classification: 'code_only', reasonCode: 'dbt_ref_not_manifest_confirmed' },
      { kind: 'jinja', classification: 'code_only', reasonCode: 'dbt_jinja_statement' },
      { kind: 'jinja', classification: 'code_only', reasonCode: 'dbt_jinja_comment' },
    ]);
    expect(result.diagnostics).toHaveLength(4);
    expect(result.diagnostics[0]).toEqual(
      expect.objectContaining({
        code: 'dbt_semantic_region_code_only',
        severity: 'warning',
        subject: expect.objectContaining({
          kind: 'region',
          path: 'models/orders.sql',
        }),
        evidence: expect.objectContaining({ path: 'models/orders.sql' }),
      })
    );
  });

  it('refuses to infer a supported region when multiple manifest identities match', () => {
    const result = projectDbtSemanticRegions({
      identities: [
        {
          ...identities[0],
          dependencyUniqueIds: [
            ...identities[0].dependencyUniqueIds,
            'model.package_two.customers',
          ],
        },
        ...identities.slice(1),
        {
          uniqueId: 'model.package_two.customers',
          resourceType: 'model' as const,
          name: 'customers',
          packageName: 'package_two',
          originalFilePath: 'packages/customers.sql',
          dependencyUniqueIds: [],
          macroUniqueIds: [],
        },
      ],
      files: [
        {
          path: 'models/orders.sql',
          content:
            "select * from {{ ref('customers') }} cross join {{ ref('package_two', 'customers') }}",
        },
      ],
    });

    expect(result.regions).toEqual([
      expect.objectContaining({
        kind: 'ref',
        classification: 'code_only',
        reasonCode: 'dbt_ref_ambiguous',
      }),
      expect.objectContaining({
        kind: 'ref',
        classification: 'supported',
        targetUniqueId: 'model.package_two.customers',
      }),
    ]);
  });
});
