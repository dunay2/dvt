/** Interpret local package declarations without evaluating project Jinja. */
import {
  DBT_LOCAL_PACKAGE_LIMIT,
  DbtLocalPackageNameSchema,
  DbtLocalPackageVersionSchema,
} from '@dvt/contracts';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

import {
  DbtPackageInstallationError,
  type DbtLocalPackage,
} from '../../application/ports/dbtProjectPackages.js';

import {
  evaluateDbtProjectPathPolicy,
  resolveDbtProjectDirectoryPartition,
} from './dbtProjectPathPolicy.js';

const projectSchema = z.object({ name: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/u) });
const declaration = z
  .object({ local: z.string().regex(/^vendor\/[a-z][a-z0-9_]{0,62}$/u) })
  .strict();
const declarations = z
  .object({ packages: z.array(declaration).min(1).max(DBT_LOCAL_PACKAGE_LIMIT) })
  .strict();
const packageSchema = z
  .object({
    name: z.string(),
    version: z.string(),
    'config-version': z.literal(2),
  })
  .strict();
const nativeLock = z
  .object({
    packages: z
      .array(declaration.extend({ name: z.string() }))
      .min(1)
      .max(DBT_LOCAL_PACKAGE_LIMIT),
    sha1_hash: z.string().regex(/^[0-9a-f]{40}$/u),
  })
  .strict();

function yaml(content: string | undefined): unknown {
  if (!content || content.length > 256_000) throw new DbtPackageInstallationError('invalid');
  return parseYaml(content, { maxAliasCount: 0, version: '1.2', logLevel: 'error' }) as unknown;
}

function requireDefaultInstallation(directories: readonly string[]): void {
  if (directories.length !== 1 || directories[0] !== 'dbt_packages')
    throw new DbtPackageInstallationError('invalid');
}

function checkProject(files: ReadonlyMap<string, string>): string {
  if (files.has('dependencies.yml') || files.has('dependencies.yaml'))
    throw new DbtPackageInstallationError('invalid');
  const config = files.get('dbt_project.yml') ?? '';
  const project = projectSchema.parse(yaml(config));
  if (!evaluateDbtProjectPathPolicy(config).ok) throw new DbtPackageInstallationError('invalid');
  const paths = resolveDbtProjectDirectoryPartition(config);
  const directories = [...paths.generatedArtifactDirectories, ...paths.sourceDirectories];
  requireDefaultInstallation(paths.installedDependencyDirectories);
  if (directories.some((path) => /^(?:\.$|vendor(?:\/|$))/iu.test(path)))
    throw new DbtPackageInstallationError('invalid');
  return project.name;
}

export function isMacroPath(path: string): boolean {
  if (!path.startsWith('macros/') || !path.endsWith('.sql')) return false;
  return path
    .slice(0, -4)
    .split('/')
    .every(
      (part) =>
        /^[A-Za-z_][A-Za-z0-9_]*$/u.test(part) &&
        !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/iu.test(part)
    );
}

function requireMacroPackage(contents: DbtLocalPackage['files']): void {
  const identities = new Set(contents.map((file) => file.path.toLowerCase()));
  if (contents.length < 2 || identities.size !== contents.length)
    throw new DbtPackageInstallationError('invalid');
  if (contents.some((file) => file.path !== 'dbt_project.yml' && !isMacroPath(file.path)))
    throw new DbtPackageInstallationError('invalid');
}

function inspectPackage(files: ReadonlyMap<string, string>, local: string): DbtLocalPackage {
  const prefix = local + '/';
  const config = packageSchema.parse(yaml(files.get(prefix + 'dbt_project.yml')));
  DbtLocalPackageNameSchema.parse(config.name);
  DbtLocalPackageVersionSchema.parse(config.version);
  if (local !== 'vendor/' + config.name) throw new DbtPackageInstallationError('invalid');
  const contents = [...files]
    .filter(([path]) => path.startsWith(prefix))
    .map(([path, content]) => ({ path: path.slice(prefix.length), content }));
  requireMacroPackage(contents);
  return { name: config.name, version: config.version, files: contents };
}

function requireExactDeclarations(
  files: ReadonlyMap<string, string>,
  locals: readonly string[]
): void {
  const unique = new Set(locals);
  const undeclared = [...files.keys()].some(
    (path) => path.startsWith('vendor/') && !unique.has(path.split('/').slice(0, 2).join('/'))
  );
  if (unique.size !== locals.length || undeclared) throw new DbtPackageInstallationError('invalid');
}

export function inspectLocalDbtPackages(
  files: ReadonlyMap<string, string>
): readonly DbtLocalPackage[] {
  try {
    const project = checkProject(files);
    const { packages } = declarations.parse(yaml(files.get('packages.yml')));
    const locals = packages.map((item) => item.local);
    requireExactDeclarations(files, locals);
    const resolved = locals.map((local) => inspectPackage(files, local));
    if (resolved.some((item) => item.name === project))
      throw new DbtPackageInstallationError('invalid');
    return resolved;
  } catch {
    throw new DbtPackageInstallationError('invalid');
  }
}

function lockContent(lock: string, packages: readonly DbtLocalPackage[]): string {
  const parsed = nativeLock.parse(yaml(lock));
  const expected = new Set(packages.map((item) => item.name));
  const matches = parsed.packages.every(
    ({ name, local }) => local === 'vendor/' + name && expected.delete(name)
  );
  if (!matches || expected.size > 0) throw new DbtPackageInstallationError('unavailable');
  return JSON.stringify(parsed);
}

export function verifyPackageLock(
  packages: readonly DbtLocalPackage[],
  lock: string,
  existing?: string
): string {
  const current = lockContent(lock, packages);
  if (existing === undefined) return lock;
  try {
    if (lockContent(existing, packages) === current) return existing;
  } catch {
    throw new DbtPackageInstallationError('conflict');
  }
  throw new DbtPackageInstallationError('conflict');
}
