/** Owned concern: compile operation, selection and target isolation using the unchanged native-analysis fixture. */
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { sha256HexUtf8 } from '@dvt/crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { DbtProjectAnalysis } from '../../../src/application/ports/dbtProjectAnalysis.js';
import { DbtCompiledAnalysisCache } from '../../../src/infrastructure/dbt/dbtCompiledAnalysisCache.js';

import {
  createDbtAnalysisReuseFixture,
  deferredSignal,
  REUSE_PROFILE,
  type DbtAnalysisReuseFixture,
} from './dbtAnalysisReuseFixtures.js';

describe('native dbt analysis reuse compile operation, selection and target isolation', () => {
  let fixture: DbtAnalysisReuseFixture;
  beforeEach(async () => {
    fixture = await createDbtAnalysisReuseFixture();
  });
  afterEach(async () => {
    await fixture.dispose();
  });

  it('restores compile evidence across analyzers and replaces corrupt or incompatible entries', async () => {
    const directory = path.join(fixture.root, 'cache');
    await mkdir(directory, { mode: 0o700 });
    const executable = path.join(fixture.root, 'dbt');
    await writeFile(executable, 'native launcher fixture');
    const input = {
      ...fixture.input,
      operation: { kind: 'compile' as const, selectors: ['orders'] },
    };
    const compile = (runtimeSha256 = 'a'.repeat(64)): Promise<DbtProjectAnalysis> =>
      fixture
        .analyzer({
          dbtExecutable: executable,
          compiledCache: { directory, runtimeSha256 },
        })
        .analyze(input);

    const first = await compile();
    expect(await compile()).toEqual(first);
    expect(fixture.run).toHaveBeenCalledTimes(1);
    const entries = await readdir(directory);
    expect(entries).toHaveLength(1);
    await writeFile(path.join(directory, entries[0]!), 'corrupt');
    expect((await compile()).analysisSha256).toBe(first.analysisSha256);
    expect(fixture.run).toHaveBeenCalledTimes(2);
    await compile();
    expect(fixture.run).toHaveBeenCalledTimes(2);
    await compile('b'.repeat(64));
    await fixture.writeSource('models/clients.sql', 'select 2 as client_id');
    await compile('b'.repeat(64));
    expect(fixture.run).toHaveBeenCalledTimes(4);
  });

  it('discards version 3 evidence from the alphabetic column projection and accepts a fresh entry', async () => {
    const directory = path.join(fixture.root, 'cache');
    const dbtExecutable = path.join(fixture.root, 'dbt');
    const launcher = 'native launcher fixture';
    const runtimeSha256 = 'a'.repeat(64);
    const reuseKey = 'order-declaration';
    await mkdir(directory, { mode: 0o700 });
    await writeFile(dbtExecutable, launcher);
    const oldKey = sha256HexUtf8(
      JSON.stringify([3, runtimeSha256, sha256HexUtf8(launcher), reuseKey])
    );
    const slot = Number.parseInt(oldKey.slice(0, 8), 16) % 8;
    const payload = JSON.stringify(['customer_id', 'order_id']);
    await writeFile(
      path.join(directory, `compile-${slot}.cache`),
      `${oldKey}\n${sha256HexUtf8(payload)}\n${payload}`
    );
    const cache = new DbtCompiledAnalysisCache({
      directory,
      dbtExecutable,
      runtimeSha256,
      workspaceFilesRoot: fixture.workspaceFilesRoot,
    });
    expect(await cache.read(reuseKey)).toBeUndefined();
    const current = JSON.stringify(['order_id', 'customer_id']);
    await cache.write({ reuseKey, payload: current });
    expect(await cache.read(reuseKey)).toBe(current);
  });

  it('partitions native compilation reuse by execution target', async () => {
    const analyzer = fixture.analyzer();
    const compile = (targetName: string): Promise<DbtProjectAnalysis> =>
      analyzer.analyze({
        ...fixture.input,
        operation: { kind: 'compile', selectors: ['orders'], targetName },
      });
    await compile('analysis');
    await compile('analysis');
    expect(fixture.run).toHaveBeenCalledTimes(1);
    await compile('production');
    expect(fixture.run).toHaveBeenCalledTimes(2);
    expect(
      fixture.run.mock.calls.map(([input]) => {
        const targetIndex = input.args.indexOf('--target');
        return input.args.slice(targetIndex, targetIndex + 2);
      })
    ).toEqual([
      ['--target', 'analysis'],
      ['--target', 'production'],
    ]);
  });

  it('compiles each distinct resolved variable set with exactly those CLI values', async () => {
    const analyzer = fixture.analyzer();
    const compile = (dbtVariablesJson?: string): Promise<DbtProjectAnalysis> =>
      analyzer.analyze({
        ...fixture.input,
        operation: {
          kind: 'compile',
          selectors: ['orders'],
          ...(dbtVariablesJson === undefined ? {} : { dbtVariablesJson }),
        },
      });
    const withZero = '{"amount":0,"use_amount":true}';
    const disabled = '{"use_amount":false}';
    for (const variables of [undefined, withZero, withZero, disabled]) await compile(variables);
    expect(
      fixture.run.mock.calls.map(([{ args }]) => {
        const index = args.indexOf('--vars');
        return index === -1 ? undefined : args[index + 1];
      })
    ).toEqual([undefined, withZero, disabled]);
    const protectedArgs = ['--log-level', 'none', '--log-level-file', 'none', '--no-print'];
    for (const [{ args }] of fixture.run.mock.calls.slice(1)) {
      const index = args.indexOf('--log-level');
      expect(args.slice(index, index + protectedArgs.length)).toEqual(protectedArgs);
    }
  });

  it.each(
    (['parse', 'compile'] as const).flatMap((kind) =>
      (['model', 'profile'] as const).map((location) => [kind, location] as const)
    )
  )('bypasses %s reuse for dynamic Jinja in the %s', async (kind, location) => {
    const input = {
      ...fixture.input,
      operation: kind === 'parse' ? { kind } : { kind, selectors: ['orders'] },
    };
    if (location === 'model')
      await fixture.writeSource('models/orders.sql', 'select {{ run_started_at }}\n');
    else
      await fixture.writeProfile(
        REUSE_PROFILE.replace('schema: public', 'schema: "{{ env_var(\'DBT_SCHEMA\') }}"')
      );
    const analyzer = fixture.analyzer();
    expect((await analyzer.analyze(input)).status).toBe('valid');
    expect((await analyzer.analyze(input)).status).toBe('valid');
    expect(fixture.run).toHaveBeenCalledTimes(2);
  });

  it('executes compilation independently from retained parse evidence', async () => {
    const analyzer = fixture.analyzer();
    await analyzer.analyze(fixture.input);
    const compile = {
      ...fixture.input,
      operation: { kind: 'compile' as const, selectors: ['orders'] },
    };
    const compiled = await analyzer.analyze(compile);
    expect(compiled.resources.find((resource) => resource.name === 'orders')?.compiledSql).toBe(
      'select client_id from "public"."clients"'
    );
    expect(await analyzer.analyze(compile)).toEqual(compiled);
    await analyzer.analyze(fixture.input);
    expect(fixture.run).toHaveBeenCalledTimes(2);
    expect(fixture.run.mock.calls.slice(1).every(([input]) => input.args[0] === 'compile')).toBe(
      true
    );
  });

  it('separates model selections and shares reordered equivalent compilation selections', async () => {
    const analyzer = fixture.analyzer();
    const compile = (selectors: readonly string[]): ReturnType<typeof analyzer.analyze> =>
      analyzer.analyze({ ...fixture.input, operation: { kind: 'compile', selectors } });
    const orders = await compile(['orders']);
    const clients = await compile(['clients']);
    expect(
      orders.resources.find((resource) => resource.name === 'clients')?.compiledSql
    ).toBeUndefined();
    expect(
      clients.resources.find((resource) => resource.name === 'orders')?.compiledSql
    ).toBeUndefined();
    const both = await compile(['orders', 'clients']);
    expect(await compile(['clients', 'orders', 'clients'])).toEqual(both);
    expect(fixture.run).toHaveBeenCalledTimes(3);
  });

  it('joins concurrent static compilations without borrowing parse evidence', async () => {
    const analyzer = fixture.analyzer();
    await analyzer.analyze(fixture.input);
    const started = deferredSignal();
    const release = deferredSignal();
    fixture.run.mockImplementation(async (input) => {
      started.resolve();
      await release.promise;
      return fixture.complete(input);
    });
    const input = {
      ...fixture.input,
      operation: { kind: 'compile' as const, selectors: ['orders'] },
    };
    const pending = [1, 2, 3].map(() => analyzer.analyze(input));
    await started.promise;
    release.resolve();
    const results = await Promise.all(pending);
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
    expect(
      results[0]?.resources.find((resource) => resource.name === 'orders')?.compiledSql
    ).toBeDefined();
    expect(fixture.run).toHaveBeenCalledTimes(2);
  });
});
