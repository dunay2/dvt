/** Verify the native resolution and preserve any equivalent committed lock byte for byte. */
import { DBT_LOCAL_PACKAGE_LIMIT } from '@dvt/contracts';
import { z } from 'zod';

import {
  DbtPackageInstallationError,
  type DbtLocalPackage,
} from '../../application/ports/dbtProjectPackages.js';

import { localPackageDeclaration, parseDbtPackageYaml } from './dbtPackageDeclarations.js';

const nativeLock = z
  .object({
    packages: z
      .array(localPackageDeclaration.extend({ name: z.string() }))
      .min(1)
      .max(DBT_LOCAL_PACKAGE_LIMIT),
    sha1_hash: z.string().regex(/^[0-9a-f]{40}$/u),
  })
  .strict();

function lockContent(lock: string, packages: readonly DbtLocalPackage[]): string {
  const parsed = nativeLock.parse(parseDbtPackageYaml(lock));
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
