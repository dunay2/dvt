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
import { isMacroPath } from '../../application/services/dbt/dbtSourceFilePolicy.js';

import {
  evaluateDbtProjectPathPolicy,
  resolveDbtProjectDirectoryPartition,
} from './dbtProjectPathPolicy.js';

const projectSchema = z.object({ name: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/u) });
export const localPackageDeclaration = z
  .object({ local: z.string().regex(/^vendor\/[a-z][a-z0-9_]{0,62}$/u) })
  .strict();
const declarations = z
  .object({ packages: z.array(localPackageDeclaration).min(1).max(DBT_LOCAL_PACKAGE_LIMIT) })
  .strict();
const packageSchema = z
  .object({
    name: z.string(),
    version: z.string(),
    'config-version': z.literal(2),
  })
  .strict();
function requireValidInput(valid: boolean): asserts valid {
  if (!valid) throw new DbtPackageInstallationError('invalid');
}

export function parseDbtPackageYaml(content: string | undefined): unknown {
  requireValidInput(content !== undefined && content.length > 0 && content.length <= 256_000);
  return parseYaml(content, { maxAliasCount: 0, version: '1.2', logLevel: 'error' }) as unknown;
}

function checkProject(files: ReadonlyMap<string, string>): string {
  requireValidInput(!files.has('dependencies.yml') && !files.has('dependencies.yaml'));
  const config = files.get('dbt_project.yml') ?? '';
  const project = projectSchema.parse(parseDbtPackageYaml(config));
  requireValidInput(evaluateDbtProjectPathPolicy(config).ok);
  const paths = resolveDbtProjectDirectoryPartition(config);
  const directories = [...paths.generatedArtifactDirectories, ...paths.sourceDirectories];
  z.tuple([z.literal('dbt_packages')]).parse(paths.installedDependencyDirectories);
  requireValidInput(directories.every((path) => !/^(?:\.$|vendor(?:\/|$))/iu.test(path)));
  return project.name;
}

function requireMacroPackage(contents: DbtLocalPackage['files']): void {
  const identities = new Set(contents.map((file) => file.path.toLowerCase()));
  requireValidInput(contents.length >= 2 && identities.size === contents.length);
  requireValidInput(
    contents.every((file) => file.path === 'dbt_project.yml' || isMacroPath(file.path))
  );
}

function inspectPackage(files: ReadonlyMap<string, string>, local: string): DbtLocalPackage {
  const prefix = local + '/';
  const config = packageSchema.parse(parseDbtPackageYaml(files.get(prefix + 'dbt_project.yml')));
  DbtLocalPackageNameSchema.parse(config.name);
  DbtLocalPackageVersionSchema.parse(config.version);
  requireValidInput(local === 'vendor/' + config.name);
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
  requireValidInput(unique.size === locals.length && !undeclared);
}

export function inspectLocalDbtPackages(
  files: ReadonlyMap<string, string>
): readonly DbtLocalPackage[] {
  try {
    const project = checkProject(files);
    const { packages } = declarations.parse(parseDbtPackageYaml(files.get('packages.yml')));
    const locals = packages.map((item) => item.local);
    requireExactDeclarations(files, locals);
    const resolved = locals.map((local) => inspectPackage(files, local));
    requireValidInput(resolved.every((item) => item.name !== project));
    return resolved;
  } catch {
    throw new DbtPackageInstallationError('invalid');
  }
}
