import { DbtPackageInstallationError } from '../../ports/dbtProjectPackages.js';
/** Shared file exclusions for project snapshots and explicit package installs. */
const SENSITIVE_FILE_NAME =
  /^(?:\.env(?:\..+)?|credentials?(?:\..+)?|profiles?\.(?:yml|yaml)|secrets?(?:\..+)?|service[-_]?account(?:\..+)?)$/iu;
const SENSITIVE_FILE_EXTENSION = /\.(?:key|p12|pem|pfx)$/iu;
export function isSensitiveDbtFileName(name: string): boolean {
  return SENSITIVE_FILE_NAME.test(name) || SENSITIVE_FILE_EXTENSION.test(name);
}

const rootFiles = new Set(['packages.yml', 'dbt_project.yml', 'package-lock.yml']);
const reserved =
  /^(?:(?:vendor|dbt_packages)(?:\/|$)|(?:dependencies|packages|package-lock|dbt_project)\.ya?ml$)/iu;

const invalidNames = new Set(['', '.', '..']);
function invalidSegment(part: string): boolean {
  return invalidNames.has(part) || isSensitiveDbtFileName(part);
}

function relativeInput(path: string, prefix: string): string {
  const relative = path.slice(prefix.length);
  const invalid = relative.split('/').some(invalidSegment);
  if (!path.startsWith(prefix)) throw new DbtPackageInstallationError('invalid');
  if (invalid || /[\\:%]/u.test(relative)) throw new DbtPackageInstallationError('invalid');
  return relative;
}

function installationInput(relative: string): boolean {
  if (rootFiles.has(relative)) return true;
  if (relative.startsWith('vendor/') || relative.startsWith('dbt_packages/')) return true;
  if (reserved.test(relative)) throw new DbtPackageInstallationError('invalid');
  return false;
}

export function packageInputPaths(paths: readonly string[], prefix: string): readonly string[] {
  return paths.map((path) => relativeInput(path, prefix)).filter(installationInput);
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
