/** Verify the command and selector delivered to a single native dbt process. */
import { describe, expect, it, vi, type Mock } from 'vitest';

import { DbtCliPluginRunner, TEMPORAL_DBT_PLUGIN_EXECUTABLE_STEP_KINDS } from '../src/index.js';

import { INPUT, createRuntimeProfileMaterializer } from './dbtRunnerFixture.js';

function setupCommand(): {
  runner: DbtCliPluginRunner;
  runCommand: Mock<() => Promise<{ stdout: string; stderr: string }>>;
} {
  const runCommand = vi.fn(async () => ({ stdout: 'ok', stderr: '' }));
  const runner = new DbtCliPluginRunner({
    bundleReader: { read: vi.fn(async () => new Uint8Array()) },
    materializeProject: async () => ({
      projectDir: '/tmp/dbt-project',
      cleanup: async () => undefined,
    }),
    materializeRuntimeProfile: createRuntimeProfileMaterializer(),
    runCommand,
    dbtBin: 'dbt',
  });
  return { runCommand, runner };
}

async function expectSelectorRefusal(
  identity: Readonly<{ stepId: string; kind: string }>,
  dbtStepSelector: unknown
): Promise<void> {
  const { runner, runCommand } = setupCommand();
  const step = { ...identity, dependsOn: [], stepTypeConfig: { custom: { dbtStepSelector } } };
  await expect(runner.execute({ ...INPUT, step })).resolves.toMatchObject({
    status: 'FAILED',
    failureReason: 'DBT_STEP_SELECTOR_INVALID',
  });
  expect(runCommand).not.toHaveBeenCalled();
}

describe('native commands for an authorized file resource', () => {
  const model = 'model.analytics.orders';
  const sql = 'package:analytics,resource_type:model,file:orders.sql,fqn:analytics.sales.orders';
  const source = 'source.analytics.raw.orders';
  const yml = 'package:analytics,resource_type:source,file:tables.yml,source:raw.orders';
  const cases = [
    ['DBT_BUILD', model, sql, { command: ['build'], extra: ['--indirect-selection', 'empty'] }],
    ['DBT_SOURCE_FRESHNESS', source, yml, { command: ['source', 'freshness'], extra: [] }],
    ['DBT_DOCS', model, sql, { command: ['docs', 'generate'], extra: [] }],
  ] as const;

  it.each(cases)(
    'dispatches %s as separate literal arguments',
    async (kind, stepId, selector, { command, extra }) => {
      const { runner, runCommand } = setupCommand();
      const dbtStepSelector = { version: 'v1', uniqueId: stepId, selector };
      const step = { stepId, kind, dependsOn: [], stepTypeConfig: { custom: { dbtStepSelector } } };
      await expect(runner.execute({ ...INPUT, step })).resolves.toMatchObject({
        status: 'COMPLETED',
      });
      expect(runCommand).toHaveBeenCalledWith(
        'dbt',
        [
          ...command,
          '--select',
          selector,
          ...extra,
          '--target',
          'analytics',
          '--profiles-dir',
          '/tmp/dbt-profile',
        ],
        expect.objectContaining({ expectedUniqueId: stepId })
      );
    }
  );

  it.each(cases)(
    'refuses absent, broad, changed and wrong-kind %s selectors',
    async (kind, stepId, selector) => {
      const valid = { version: 'v1', uniqueId: stepId, selector };
      for (const dbtStepSelector of [
        undefined,
        { ...valid, selector: selector + '+' },
        { ...valid, selector: selector.replace('orders', '*') },
        { ...valid, uniqueId: stepId + '.other' },
        { ...valid, selector: selector === sql ? yml : sql },
      ]) {
        await expectSelectorRefusal({ stepId, kind }, dbtStepSelector);
      }
    }
  );
});

describe('native unit test selection', () => {
  const stepId = 'unit_test.analytics.orders.cents';
  const selector =
    'package:analytics,resource_type:unit_test,file:checks.yml,fqn:analytics.orders.cents';
  const target = { version: 'v1', uniqueId: stepId, selector };
  const unit = { stepId, kind: 'DBT_TEST', dependsOn: [] };
  it('uses the exact unit selector', async () => {
    const { runner, runCommand } = setupCommand();
    const step = { ...unit, stepTypeConfig: { custom: { dbtStepSelector: target } } };
    await expect(runner.execute({ ...INPUT, step })).resolves.toMatchObject({
      status: 'COMPLETED',
    });
    expect(runCommand).toHaveBeenCalledWith(
      'dbt',
      expect.arrayContaining(['test', '--select', selector]),
      expect.objectContaining({ expectedUniqueId: stepId })
    );
  });
  it.each([
    undefined,
    { ...target, selector: '*' },
    { ...target, uniqueId: 'unit_test.analytics.orders.other' },
    { ...target, selector: selector.replace('resource_type:unit_test', 'resource_type:test') },
    { ...target, selector: selector.replace('fqn:analytics', 'fqn:*') },
  ])('refuses a broad or mismatched unit selector', (candidate) =>
    expectSelectorRefusal(unit, candidate)
  );
});

describe('dbt command selection', () => {
  it('maps DBT_TEST to dbt test', async () => {
    const { runner, runCommand } = setupCommand();

    await runner.execute({
      ...INPUT,
      step: { stepId: 'test.analytics.orders', kind: 'DBT_TEST', dependsOn: [] },
      pluginContext: {
        projectBundleRef: {
          uri: `s3://bundle/tenants/tenant-1/${'b'.repeat(64)}`,
          kind: 'dbt-project-bundle',
          sha256: 'b'.repeat(64),
          tenantId: 'tenant-1',
        },
        credentialRef: 'env:DBT_PROFILES_DIR',
      },
    });

    expect(runCommand).toHaveBeenCalledWith(
      'dbt',
      ['test', '--select', 'test.analytics.orders', '--profiles-dir', '/tmp/dbt-profile'],
      { cwd: '/tmp/dbt-project' }
    );
  });

  it('uses the governed DBT resource selector without changing the graph step identity', async () => {
    const { runner, runCommand } = setupCommand();

    const result = await runner.execute({
      ...INPUT,
      step: {
        stepId: 'dbt-test-1',
        kind: 'DBT_TEST',
        dependsOn: ['dbt-model-1'],
        stepTypeConfig: {
          custom: {
            dbtStepSelector: {
              version: 'v1',
              selector: 'not_null_orders_model_order_id',
              uniqueId: 'test.analytics.not_null_orders_model_order_id.a38ba3',
            },
          },
        },
      },
    });

    expect(result).toEqual({ stepId: 'dbt-test-1', status: 'COMPLETED' });
    expect(runCommand).toHaveBeenCalledWith(
      'dbt',
      [
        'test',
        '--select',
        'not_null_orders_model_order_id',
        '--target',
        'analytics',
        '--profiles-dir',
        '/tmp/dbt-profile',
      ],
      {
        cwd: '/tmp/dbt-project',
        expectedUniqueId: 'test.analytics.not_null_orders_model_order_id.a38ba3',
      }
    );
  });

  it('fails closed before process execution when the DBT selector is malformed', async () => {
    const { runner, runCommand } = setupCommand();

    const result = await runner.execute({
      ...INPUT,
      step: {
        ...INPUT.step,
        stepTypeConfig: {
          custom: {
            dbtStepSelector: { version: 'v1', selector: '  ' },
          },
        },
      },
    });

    expect(result).toEqual({
      stepId: INPUT.step.stepId,
      status: 'FAILED',
      failureReason: 'DBT_STEP_SELECTOR_INVALID',
      error: 'DBT_STEP_SELECTOR_INVALID',
    });
    expect(runCommand).not.toHaveBeenCalled();
  });

  it.each([
    ['DBT_MODEL', 'run'],
    ['DBT_TEST', 'test'],
    ['DBT_SNAPSHOT', 'snapshot'],
  ] as const)('maps %s through the Temporal DBT plugin command table', async (kind, command) => {
    const { runner, runCommand } = setupCommand();

    await runner.execute({
      ...INPUT,
      step: { stepId: `${kind.toLowerCase()}.analytics.orders`, kind, dependsOn: [] },
    });

    expect(TEMPORAL_DBT_PLUGIN_EXECUTABLE_STEP_KINDS).toContain(kind);
    expect(runCommand).toHaveBeenCalledWith(
      'dbt',
      [
        command,
        '--select',
        `${kind.toLowerCase()}.analytics.orders`,
        '--target',
        'analytics',
        '--profiles-dir',
        '/tmp/dbt-profile',
      ],
      { cwd: '/tmp/dbt-project' }
    );
  });

  const stepId = 'seed.analytics.customers';
  const selector =
    'package:analytics,resource_type:seed,file:customers.csv,fqn:analytics.imports.customers';
  const seed = { stepId, kind: 'DBT_SEED', dependsOn: [] };
  const target = { version: 'v1', uniqueId: stepId, selector };

  it('loads one CSV and verifies the native seed id', async () => {
    const { runner, runCommand } = setupCommand();
    const step = { ...seed, stepTypeConfig: { custom: { dbtStepSelector: target } } };
    expect(await runner.execute({ ...INPUT, step })).toEqual({ stepId, status: 'COMPLETED' });
    expect(runCommand).toHaveBeenCalledWith(
      'dbt',
      ['seed', '--select', selector, '--target', 'analytics', '--profiles-dir', '/tmp/dbt-profile'],
      { cwd: '/tmp/dbt-project', expectedUniqueId: stepId }
    );
  });

  it.each([
    undefined,
    { ...target, selector: '*' },
    { ...target, uniqueId: 'seed.other.customers' },
  ])('rejects a missing, broad or conflicting CSV selector before writing', (candidate) =>
    expectSelectorRefusal(seed, candidate)
  );
});
