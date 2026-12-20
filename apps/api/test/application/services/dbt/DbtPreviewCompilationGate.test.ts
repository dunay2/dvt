/**
 * Owned concern: prove compile admission rejects absent native SQL and mismatched source evidence.
 * @decision Exercise compiler outcomes through the existing analyzer port.
 * @consequence A successful parse or missing compiled SQL cannot admit a file plan.
 */
import type { DbtStepSelector } from '@dvt/contracts';
import { asSha256HexString } from '@dvt/contracts';
import { describe, expect, it, vi, type Mock } from 'vitest';

import type {
  DbtProjectAnalysis,
  IDbtProjectAnalyzerPort,
} from '../../../../src/application/ports/dbtProjectAnalysis.js';
import { DbtPreviewCompilationGate } from '../../../../src/application/services/dbt/DbtPreviewCompilationGate.js';
import {
  SELECTED_MODEL_ANALYSIS_SCOPE as scope,
  validSelectedModelProjectAnalysis,
} from '../../analyzeSelectedDbtModelQuery.fixtures.js';

const model = {
  uniqueId: 'model.analytics.orders',
  resourceType: 'model' as const,
  name: 'orders',
  packageName: 'analytics',
  originalFilePath: 'models/orders.sql',
  fqn: ['analytics', 'orders'],
  columns: [],
  tags: [],
  codeOnlyReasons: [],
};
const input = {
  scope,
  projectRoot: 'analytics',
  contentSetSha256: 'd'.repeat(64),
  dbtVersion: '1.10.0',
  adapter: 'postgres',
  targetName: 'production',
  resources: [model],
};
const modelSelector = 'package:analytics,resource_type:model,file:orders.sql,fqn:analytics.orders';

function setup(): {
  analysis: DbtProjectAnalysis;
  analyze: Mock<IDbtProjectAnalyzerPort['analyze']>;
  gate: DbtPreviewCompilationGate;
} {
  const analysis = {
    ...validSelectedModelProjectAnalysis(),
    resources: [{ ...model, compiledSql: 'select 1 as order_id' }],
  };
  const analyze = vi.fn<IDbtProjectAnalyzerPort['analyze']>().mockResolvedValue(analysis);
  return { analysis, analyze, gate: new DbtPreviewCompilationGate({ analyze }) };
}

describe('Authorized SQL readback', () => {
  const inspectDbtModel = {
    uniqueId: model.uniqueId,
    fileSha256: asSha256HexString('a'.repeat(64)),
  };
  it('returns the original SQL and immediate dependencies from the single compilation', async () => {
    const { gate, analyze } = setup();
    const result = await gate.execute({ ...input, inspectDbtModel });
    expect(analyze).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      ok: true,
      dbtModelSql: {
        ...inspectDbtModel,
        originalFilePath: model.originalFilePath,
        compiledSql: 'select 1 as order_id',
        dependencyUniqueIds: ['source.analytics.raw.orders'],
      },
    });
  });
  it('keeps native text out of ordinary decisions', async () => {
    const { gate } = setup();
    expect(await gate.execute(input)).not.toHaveProperty('dbtModelSql');
  });
  it.each([
    { fileSha256: asSha256HexString('b'.repeat(64)) },
    { uniqueId: 'model.analytics.other' },
  ])('rejects a stale or unselected file before returning evidence %#', async (patch) => {
    const { gate } = setup();
    expect(
      await gate.execute({ ...input, inspectDbtModel: { ...inspectDbtModel, ...patch } })
    ).toMatchObject({ ok: false });
  });
  it.each(['duplicate', 'oversize', 'relocated'] as const)('rejects %s output', async (reason) => {
    const { gate, analyze, analysis } = setup();
    const [item] = analysis.resources;
    const alternatives = {
      duplicate: [item!, item!],
      oversize: [{ ...item!, compiledSql: 'a'.repeat(1024 * 1024 + 1) }],
      relocated: [{ ...item!, originalFilePath: 'models/renamed.sql' }],
    };
    analyze.mockResolvedValue({ ...analysis, resources: alternatives[reason] });
    expect(await gate.execute({ ...input, inspectDbtModel })).toMatchObject({ ok: false });
  });
});

describe('DbtPreviewCompilationGate', () => {
  const unit = {
    ...model,
    resourceType: 'unit_test' as const,
    uniqueId: 'unit_test.analytics.orders.cents',
    originalFilePath: 'models/checks.yml',
    fqn: ['analytics', 'orders', 'cents'],
    name: 'cents',
    testMetadata: { targetUniqueId: model.uniqueId },
  };
  const unitInput = { ...input, resources: [unit], unitTargets: [model] };
  it('compiles the model and binds just the unit selector to the Run', async () => {
    const { gate, analyze, analysis } = setup();
    analyze.mockResolvedValue({ ...analysis, resources: [...analysis.resources, unit] });
    expect(await gate.execute(unitInput)).toEqual({
      ok: true,
      selectors: new Map([
        [
          unit.uniqueId,
          {
            version: 'v1',
            uniqueId: unit.uniqueId,
            selector:
              'package:analytics,resource_type:unit_test,file:checks.yml,fqn:analytics.orders.cents',
          },
        ],
      ]),
    });
    expect(analyze.mock.calls[0]?.[0].operation).toMatchObject({
      selectors: ['path:models/checks.yml', 'path:models/orders.sql'],
    });
  });
  it.each([
    { ...unit, testMetadata: { targetUniqueId: 'model.analytics.other' } },
    { ...unit, originalFilePath: 'models/changed.yml' },
    { ...unit, fqn: ['analytics', 'orders', '*'] },
  ])('refuses another unit identity or file', async (other) => {
    const { gate, analyze, analysis } = setup();
    analyze.mockResolvedValue({ ...analysis, resources: [...analysis.resources, other] });
    await expect(gate.execute(unitInput)).resolves.toMatchObject({ ok: false });
  });
  it('never accepts a unit test with an uncompiled, moved or ambiguous model', async () => {
    const { gate, analyze, analysis } = setup();
    for (const resources of [
      [model, unit],
      [{ ...model, compiledSql: 'select 1', originalFilePath: 'models/moved.sql' }, unit],
      [...analysis.resources, unit, { ...unit, uniqueId: 'unit_test.analytics.orders.other' }],
    ]) {
      analyze.mockResolvedValue({ ...analysis, resources });
      await expect(gate.execute(unitInput)).resolves.toMatchObject({ ok: false });
    }
  });
  // Parse success is not compilation evidence, even for SQL without Jinja.
  it('requires native compilation against the accepted execution target', async () => {
    const { gate, analyze } = setup();
    expect(await gate.execute(input)).toEqual({
      ok: true,
      selectors: new Map([
        [model.uniqueId, { version: 'v1', uniqueId: model.uniqueId, selector: modelSelector }],
      ]),
    });
    expect(analyze).toHaveBeenCalledExactlyOnceWith({
      scope,
      projectRoot: 'analytics',
      operation: {
        kind: 'compile',
        selectors: ['path:models/orders.sql'],
        targetName: 'production',
      },
    });
  });

  it('binds the exact admitted variables to the scoped native compile operation', async () => {
    const { gate, analyze, analysis } = setup();
    const dbtVariablesJson = '{"minimum_amount":0,"use_minimum":true}';
    await expect(
      gate.execute({ ...input, dbtVariablesJson, expectedDependencies: analysis.dependencies })
    ).resolves.toMatchObject({ ok: true });
    expect(analyze).toHaveBeenCalledExactlyOnceWith({
      scope,
      projectRoot: 'analytics',
      operation: {
        kind: 'compile',
        selectors: ['path:models/orders.sql'],
        targetName: 'production',
        dbtVariablesJson,
      },
    });
  });

  it.each(['dependency', 'materialization'] as const)(
    'refuses variables which change the authorized %s during native compilation',
    async (change) => {
      const { gate, analyze, analysis } = setup();
      analyze.mockResolvedValue({
        ...analysis,
        ...(change === 'dependency'
          ? { dependencies: [] }
          : { resources: [{ ...analysis.resources[0]!, materialized: 'incremental' }] }),
      });
      expect(
        await gate.execute({
          ...input,
          resources: [model],
          dbtVariablesJson: '{"use_minimum":true}',
          expectedDependencies: analysis.dependencies,
        })
      ).toMatchObject({ ok: false });
    }
  );

  // An old manifest or another target must never authorize materialization.
  it.each([
    ['invalid', { status: 'invalid' as const }],
    ['unavailable', { status: 'unavailable' as const }],
    ['missing output', { resources: [] }],
    ['blank SQL', { resources: [{ ...model, compiledSql: '  ' }] }],
    ['parse-only result', { resources: [model] }],
    [
      'wrong resource kind',
      { resources: [{ ...model, resourceType: 'source' as const, compiledSql: 'select 1' }] },
    ],
    ['wrong adapter', { adapterType: 'snowflake' }],
    [
      'changed source',
      {
        projectRevision: {
          ...validSelectedModelProjectAnalysis().projectRevision,
          contentSetSha256: 'f'.repeat(64),
        },
      },
    ],
    [
      'wrong project root',
      {
        projectRevision: {
          ...validSelectedModelProjectAnalysis().projectRevision,
          projectRoot: 'other',
        },
      },
    ],
    [
      'changed dbt version',
      {
        projectRevision: {
          ...validSelectedModelProjectAnalysis().projectRevision,
          dbtVersion: '1.11.0',
        },
      },
    ],
  ])('refuses %s before plan admission', async (_reason, override) => {
    const { gate, analyze, analysis } = setup();
    analyze.mockResolvedValue({ ...analysis, ...override });
    expect(await gate.execute(input)).toMatchObject({ ok: false });
  });

  it('refuses analyzer failures without exposing process details', async () => {
    const { gate, analyze } = setup();
    analyze.mockRejectedValue(new Error('private process details'));
    const result = await gate.execute(input);
    expect(result).toMatchObject({ ok: false });
    expect(JSON.stringify(result)).not.toContain('private process details');
  });

  it('does not compile an unresolvable selection', async () => {
    const { gate, analyze } = setup();
    expect(await gate.execute({ ...input, resources: [] })).toMatchObject({ ok: false });
    expect(
      await gate.execute({ ...input, resources: [{ ...model, originalFilePath: undefined }] })
    ).toMatchObject({ ok: false });
    expect(analyze).not.toHaveBeenCalled();
  });

  it('requires SQL for every selected resource', async () => {
    const { gate } = setup();
    expect(
      await gate.execute({
        ...input,
        resources: [
          model,
          { ...model, uniqueId: 'model.analytics.other', originalFilePath: 'models/other.sql' },
        ],
      })
    ).toMatchObject({ ok: false });
  });

  it.each<readonly [string, readonly string[] | undefined]>([
    ['absent FQN', undefined],
    ['selector operator in FQN', ['analytics', 'orders+']],
  ])('rejects %s before an imprecise command can execute', async (_name, fqn) => {
    const { gate, analyze, analysis } = setup();
    const resource = { ...analysis.resources[0]! };
    delete resource.fqn;
    analyze.mockResolvedValue({
      ...analysis,
      resources: [{ ...resource, ...(fqn ? { fqn } : {}) }],
    });
    await expect(gate.execute(input)).resolves.toMatchObject({ ok: false });
  });
});

async function expectNativeSelector(
  resource: DbtProjectAnalysis['resources'][number],
  compiled: DbtProjectAnalysis['resources'][number],
  selector: string
): Promise<void> {
  const { gate, analysis, analyze } = setup();
  analyze.mockResolvedValue({ ...analysis, resources: [compiled] });
  const expected: DbtStepSelector = { version: 'v1', uniqueId: resource.uniqueId, selector };
  expect(await gate.execute({ ...input, resources: [resource] })).toMatchObject({
    ok: true,
    selectors: new Map([[resource.uniqueId, expected]]),
  });
}

describe('native source freshness admission', () => {
  const source = {
    ...model,
    uniqueId: 'source.analytics.raw.orders',
    resourceType: 'source' as const,
    originalFilePath: 'models/checks.yml',
    fqn: ['analytics', 'raw', 'orders'],
    sourceName: 'raw',
    identifier: 'physical_orders',
    sourceLocation: { schema: 'raw' },
    freshnessEnabled: true as const,
  };
  const compiledSource = {
    ...source,
    sourceTableDeclaration: {
      uniqueId: source.uniqueId,
      filePath: source.originalFilePath,
      sourceName: 'raw',
      tableName: 'orders',
      schema: 'raw',
      identifier: 'physical_orders',
    },
  };
  const request = { ...input, resources: [source] };
  it('binds the logical source even when it uses a physical alias', async () => {
    await expectNativeSelector(
      source,
      compiledSource,
      'package:analytics,resource_type:source,file:checks.yml,source:raw.orders'
    );
  });
  it.each([
    { originalFilePath: 'other/checks.yml' },
    { freshnessEnabled: undefined },
    { identifier: 'changed' },
    { sourceTableDeclaration: { ...compiledSource.sourceTableDeclaration, schema: 'elsewhere' } },
    { sourceName: 'different' },
  ])('rejects a changed or ineligible source %j', async (change) => {
    const { gate, analysis, analyze } = setup();
    analyze.mockResolvedValue({ ...analysis, resources: [{ ...compiledSource, ...change }] });
    expect(await gate.execute(request)).toMatchObject({ ok: false });
  });
});

describe('CSV file admission', () => {
  const seed = {
    ...model,
    uniqueId: 'seed.analytics.orders',
    resourceType: 'seed' as const,
    originalFilePath: 'seeds/orders.csv',
  };
  const request = { ...input, resources: [seed] };

  it('binds an exact native CSV selector without inventing compiled SQL', async () => {
    await expectNativeSelector(
      seed,
      seed,
      'package:analytics,resource_type:seed,file:orders.csv,fqn:analytics.orders'
    );
  });
  it.each(['other/orders.csv', 'seeds/orders.sql', undefined])(
    'rejects a changed or absent native path %s',
    async (originalFilePath) => {
      const { gate, analysis, analyze } = setup();
      analyze.mockResolvedValue({ ...analysis, resources: [{ ...seed, originalFilePath }] });
      expect(await gate.execute(request)).toMatchObject({ ok: false });
    }
  );
});
