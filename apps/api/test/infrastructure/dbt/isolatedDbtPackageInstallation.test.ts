/** Bound the native process to validated, local macro-only packages. */
import { lstat, mkdir, readFile, realpath, readdir, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import type {
  ProcessRunInput,
  ProcessRunResult,
} from '../../../src/infrastructure/dbt/dbtAnalyzerProcess.js';
import { IsolatedDbtPackageInstallation } from '../../../src/infrastructure/dbt/isolatedDbtPackageInstallation.js';

const root = 'name: qa\nversion: 1.0.0\nconfig-version: 2\non-run-start: ["select 1"]\n';
const vendor = 'vendor/raven_metrics/';
const config = "name: raven_metrics\nversion: '1.0.0'\nconfig-version: 2\n";
const macro = '{% macro cents(x) %} ({{ x }} * 100) {% endmacro %}\n';
const declaration = 'packages:\n  - local: vendor/raven_metrics\n';
const lock =
  'packages:\n  - local: vendor/raven_metrics\n    name: raven_metrics\nsha1_hash: 337144fa7b501f4897545bdc4123bba76b680b91\n';
const complete = { kind: 'completed', exitCode: 0, stdout: 'not-for-users', stderr: '' } as const;

function files(overrides: Record<string, string> = {}): Map<string, string> {
  return new Map(
    Object.entries({
      'dbt_project.yml': root,
      'packages.yml': declaration,
      [vendor + 'dbt_project.yml']: config,
      [vendor + 'macros/cents.sql']: macro,
      ...overrides,
    })
  );
}

async function nativeResult(
  cwd: string,
  output = lock,
  link = 'vendor/raven_metrics'
): Promise<void> {
  await mkdir(join(cwd, 'dbt_packages'));
  await symlink(join(cwd, link), join(cwd, 'dbt_packages/raven_metrics'), 'junction');
  await writeFile(join(cwd, 'package-lock.yml'), output);
}

function adapter(
  run: (input: ProcessRunInput) => Promise<ProcessRunResult> = vi.fn()
): IsolatedDbtPackageInstallation {
  return new IsolatedDbtPackageInstallation({
    executable: 'dbt',
    timeoutMs: 10000,
    maxOutputBytes: 4096,
    runner: { run },
  });
}

describe('local declarations', () => {
  it.each([
    'packages:\n  - package: dbt-labs/dbt_utils\n    version: 1.0.0',
    'packages:\n  - git: https://example.invalid/repo',
    'packages:\n  - local: /absolute',
    'packages:\n  - local: vendor/../other',
    'packages:\n  - local: vendor/RAVEN_METRICS',
    'packages:\n  - local: vendor/{{ var("pkg") }}',
    'packages:\n  - local: vendor/raven_metrics\n    git: malicious',
    'packages: []',
    declaration + '  - local: vendor/raven_metrics\n',
    declaration + declaration,
    'packages: &ref [*ref]',
  ])('rejects unsupported dependency declaration %#', (declarations) => {
    expect(() => adapter().inspect(files({ 'packages.yml': declarations }))).toThrow();
  });

  it.each([
    { 'dbt_project.yml': root + 'packages-install-path: ../external\n' },
    { 'dbt_project.yml': root + 'packages-install-path: alternate\n' },
    { 'dbt_project.yml': root + 'model-paths: [vendor]\n' },
    { 'dependencies.yml': declaration },
    { [vendor + 'dbt_project.yml']: config.replace('raven_metrics', 'unrelated') },
    { [vendor + 'dbt_project.yml']: config + 'on-run-end: [select 1]\n' },
    { [vendor + 'dbt_project.yml']: config.replace('1.0.0', 'latest') },
    { [vendor + 'dependencies.yml']: declaration },
    { [vendor + 'packages.yml']: declaration },
    { [vendor + 'models/other.sql']: 'select 1' },
    { [vendor + 'macros/../bad.sql']: 'select 1' },
    { 'vendor/unknown/dbt_project.yml': config },
  ])('rejects nonlocal, ambiguous or executable inputs %#', (change) => {
    expect(() => adapter().inspect(files(change))).toThrow();
  });
});

describe('isolated native package resolution', () => {
  it('exposes only the reviewed inputs, verifies the link and disposes the directory', async () => {
    let directory = '';
    const resolver = adapter(async (input) => {
      directory = input.cwd;
      expect(input.executable).toBe('dbt');
      expect(input.args[0]).toBe('deps');
      expect(input.args).toContain('--profiles-dir');
      expect(input.env).toMatchObject({
        HOME: directory,
        USERPROFILE: directory,
        DBT_SEND_ANONYMOUS_USAGE_STATS: 'false',
      });
      expect(input.env).not.toHaveProperty('DATABASE_URL');
      expect(input.env).not.toHaveProperty('DBT_PROFILES_DIR');
      const project = await readFile(join(directory, 'dbt_project.yml'), 'utf8');
      expect(project).not.toContain('on-run-start');
      expect((await readdir(directory)).sort()).toEqual([
        'dbt_project.yml',
        'packages.yml',
        'vendor',
      ]);
      expect(await readFile(join(directory, vendor, 'macros/cents.sql'), 'utf8')).toBe(macro);
      await nativeResult(directory);
      return complete;
    });
    const packages = resolver.inspect(files());
    expect(await resolver.resolve(packages)).toBe(lock);
    expect(directory).not.toHaveLength(0);
    await expect(lstat(directory)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('compares the prior native lock without disclosing it to the process', async () => {
    const resolver = adapter(async ({ cwd }) => {
      await expect(lstat(join(cwd, 'package-lock.yml'))).rejects.toMatchObject({ code: 'ENOENT' });
      await nativeResult(cwd);
      return complete;
    });
    const packages = resolver.inspect(files());
    expect(await resolver.resolve(packages, lock)).toBe(lock);
    await expect(resolver.resolve(packages, lock.replace('3371', '3372'))).rejects.toMatchObject({
      reason: 'conflict',
    });
  });
  it.each([
    { output: lock.replace('raven_metrics', 'unapproved') },
    { output: lock.replace('name: raven_metrics', 'name: unknown') },
    { output: lock + 'secret: hidden' },
    { link: 'vendor' },
  ])('rejects substituted outputs %#', async ({ output, link }) => {
    const resolver = adapter(async ({ cwd }) => {
      await nativeResult(cwd, output, link);
      return complete;
    });
    await expect(resolver.resolve(resolver.inspect(files()))).rejects.toMatchObject({
      reason: 'unavailable',
    });
  });
  it('does not disclose raw diagnostics on timeout', async () => {
    let directory = '';
    const resolver = adapter(async ({ cwd }) => {
      directory = await realpath(cwd);
      return { kind: 'unavailable', reason: 'timeout', stdout: 'sensitive', stderr: 'private' };
    });
    await expect(resolver.resolve(resolver.inspect(files()))).rejects.toMatchObject({
      reason: 'unavailable',
      message: expect.not.stringMatching(/sensitive|private/u),
    });
    await expect(lstat(directory)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
