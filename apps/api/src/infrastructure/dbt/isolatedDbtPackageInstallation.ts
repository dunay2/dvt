/** Run native deps with no access to the project profile or original dbt hooks. */
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { DbtLocalPackageNameSchema } from '@dvt/contracts';

import {
  DbtPackageInstallationError,
  type DbtLocalPackage,
  type IDbtPackageResolverPort,
} from '../../application/ports/dbtProjectPackages.js';
import { isMacroPath } from '../../application/services/dbt/dbtSourceFilePolicy.js';

import { buildSanitizedProcessEnvironment, type DbtProcessRunner } from './dbtAnalyzerProcess.js';
import { inspectLocalDbtPackages } from './dbtPackageDeclarations.js';
import { verifyPackageLock } from './dbtPackageLock.js';

type StagingProject = Readonly<{ root: string; packages: readonly DbtLocalPackage[] }>;

type Settings = Readonly<{
  executable: string;
  timeoutMs: number;
  maxOutputBytes: number;
  runner: DbtProcessRunner;
}>;

async function stagePackage(root: string, pkg: DbtLocalPackage): Promise<void> {
  const name = DbtLocalPackageNameSchema.parse(pkg.name);
  for (const { path, content } of pkg.files) {
    if (path !== 'dbt_project.yml' && !isMacroPath(path))
      throw new DbtPackageInstallationError('invalid');
    const file = join(root, 'vendor', name, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content, { flag: 'wx' });
  }
}

async function stageInputs({ root, packages }: StagingProject): Promise<void> {
  const project = "name: raven_install\nversion: '1.0.0'\nconfig-version: 2\n";
  await writeFile(join(root, 'dbt_project.yml'), project);
  for (const pkg of packages) await stagePackage(root, pkg);
  const entries = packages.map((item) => '  - local: vendor/' + item.name + '\n').join('');
  await writeFile(join(root, 'packages.yml'), 'packages:\n' + entries);
}

async function verifyTarget(root: string, { name }: DbtLocalPackage): Promise<void> {
  const source = await realpath(join(root, 'vendor', name));
  const destination = await realpath(join(root, 'dbt_packages', name));
  if (source !== destination) throw new DbtPackageInstallationError('unavailable');
}

async function readNativeLock({ root }: StagingProject): Promise<string> {
  const path = join(root, 'package-lock.yml');
  const metadata = await lstat(path);
  if (!metadata.isFile() || metadata.size > 256_000)
    throw new DbtPackageInstallationError('unavailable');
  return readFile(path, 'utf8');
}

async function checkInstallation({ root, packages }: StagingProject): Promise<void> {
  const directory = join(root, 'dbt_packages');
  if (!(await lstat(directory)).isDirectory()) throw new DbtPackageInstallationError('unavailable');
  const names = await readdir(directory);
  if (names.length !== packages.length) throw new DbtPackageInstallationError('unavailable');
  for (const item of packages) await verifyTarget(root, item);
}

export class IsolatedDbtPackageInstallation implements IDbtPackageResolverPort {
  public constructor(private readonly settings: Settings) {}

  public inspect(files: ReadonlyMap<string, string>): readonly DbtLocalPackage[] {
    return inspectLocalDbtPackages(files);
  }

  public async resolve(packages: readonly DbtLocalPackage[], existing?: string): Promise<string> {
    const cwd = await mkdtemp(join(tmpdir(), 'dvt-dbt-deps-'));
    try {
      const project = { root: cwd, packages };
      await stageInputs(project);
      await this.run(cwd);
      await checkInstallation(project);
      return verifyPackageLock(packages, await readNativeLock(project), existing);
    } catch (error) {
      if (error instanceof DbtPackageInstallationError && error.reason === 'conflict') throw error;
      throw new DbtPackageInstallationError('unavailable');
    } finally {
      await rm(cwd, { recursive: true, force: true, maxRetries: 3 });
    }
  }

  private async run(cwd: string): Promise<void> {
    const { executable, timeoutMs, maxOutputBytes, runner } = this.settings;
    const env = {
      ...buildSanitizedProcessEnvironment(process.env, cwd),
      APPDATA: cwd,
      TMPDIR: cwd,
      PYTHONUTF8: '1',
    };
    const result = await runner.run({
      executable,
      cwd,
      timeoutMs,
      maxOutputBytes,
      env,
      args: [
        'deps',
        '--no-print',
        '--log-level-file',
        'none',
        '--log-format',
        'json',
        '--profiles-dir',
        cwd,
      ],
    });
    if (result.kind !== 'completed' || result.exitCode !== 0)
      throw new DbtPackageInstallationError('unavailable');
  }
}
