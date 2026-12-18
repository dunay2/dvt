import { describe, expect, it } from 'vitest';

import {
  EXECUTION_TEMPLATE_CATALOG,
  localizeExecutionTemplate,
  resolveExecutionTemplatePreview,
  resolveExecutionTemplateSelection,
} from './templatesViewModel';
import { templateLanguage, templateOutputPath } from './templateOutput';

const files = [
  'dbt_project.yml',
  'seeds/sales_orders.csv',
  'seeds/customer_directory.csv',
  'models/sales_sources.yml',
  'models/stg_orders.sql',
  'macros/order_amount.sql',
  'models/order_values.sql',
  'models/customer_sales.sql',
  'models/orders_incremental.sql',
  'snapshots/orders_history.yml',
  'tests/generic/non_negative.sql',
  'tests/invalid_orders.sql',
  'models/sales_quality.yml',
  'models/order_docs.md',
  'models/test_stg_orders.yml',
  'analyses/sales_review.sql',
  'models/order_controls.sql',
];

describe('dbt project authoring', () => {
  it('proposes distinct paths under the bound project for both languages', () => {
    const profiles = EXECUTION_TEMPLATE_CATALOG.filter((p) => p.category === 'dbt');
    const paths = profiles.map((profile) => {
      const es = localizeExecutionTemplate(profile, 'es');
      expect(es.label).not.toBe(profile.label);
      const preview = resolveExecutionTemplatePreview(es, {});
      expect(preview.kind).toBe('ready');
      return templateOutputPath(es, preview.exportFileName, './warehouse/');
    });
    expect(paths.sort()).toEqual(files.map((file) => 'warehouse/' + file).sort());
  });

  it('keeps logical names separate from the seed and preserves native expressions', () => {
    const source = resolveExecutionTemplateSelection('sales_sources');
    const preview = resolveExecutionTemplatePreview(source, { physicalTable: 'orders_raw' });
    expect(preview).toMatchObject({ kind: 'ready', source: expect.stringContaining('orders_raw') });
    const staging = resolveExecutionTemplateSelection('stg_orders');
    expect(resolveExecutionTemplatePreview(staging, {})).toMatchObject({
      kind: 'ready',
      source: expect.stringContaining("{{ source('landing', 'orders') }}"),
    });
    const input = "{{ ref('alternate_orders') }}";
    expect(resolveExecutionTemplatePreview(staging, { orders: input })).toMatchObject({
      source: expect.stringContaining(input),
    });
  });

  it('declares the refunds switch for the Code run parameter dialog', () => {
    const template = resolveExecutionTemplateSelection('customer_sales');
    const preview = resolveExecutionTemplatePreview(template, {});
    expect(preview).toMatchObject({
      kind: 'ready',
      source: expect.stringContaining('run_parameters'),
    });
    expect(preview).toMatchObject({ source: expect.stringContaining("'name': 'include_refunds'") });
  });

  it('blocks traversal and unexpected Jinja even in renamed recipes', () => {
    const profile = resolveExecutionTemplateSelection('stg_orders');
    const unsafe: Record<string, string>[] = [
      { resourceName: '../leak' },
      { orders: "{{ run_query('select 1') }}" },
    ];
    for (const values of unsafe) {
      expect(resolveExecutionTemplatePreview(profile, values).kind).toBe('blocked');
    }
  });

  it('requires a path for unbound resources except the initial configuration', () => {
    expect(
      templateOutputPath(resolveExecutionTemplateSelection('dbt_project'), 'dbt_project.yml')
    ).toBe('dbt_project.yml');
    expect(
      templateOutputPath(resolveExecutionTemplateSelection('stg_orders'), 'stg_orders.sql')
    ).toBe('');
    expect(
      templateOutputPath(resolveExecutionTemplateSelection('calendar'), 'calendar.sql', 'crm')
    ).toBe('models/calendar.sql');
  });

  it('resolves both YAML extensions, seed data, docs and SQL consistently', () => {
    expect(['x.yml', 'x.yaml', 'x.csv', 'x.md', 'x.sql'].map(templateLanguage)).toEqual([
      'yaml',
      'yaml',
      'plaintext',
      'markdown',
      'sql',
    ]);
  });
});
