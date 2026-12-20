/** Select and pin the files touched by a local package installation. */
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import {
  DbtPackageInstallationError,
  type DbtLocalPackage,
  type DbtPackageInstallationPorts,
} from '../../ports/dbtProjectPackages.js';
import type {
  WorkspaceFileBatchMutation,
  WorkspaceStorageScope,
} from '../../ports/workspaceFiles.js';

import { packageInputPaths } from './dbtSourceFilePolicy.js';

const lockPath = 'package-lock.yml';
const installed = 'dbt_packages/';
const maxInputBytes = 12_000_000;

type ProjectFiles = Readonly<{
  root: string;
  prefix: string;
  paths: readonly string[];
  files: ReadonlyMap<string, string>;
}>;

export async function readPackageInputs(
  ports: DbtPackageInstallationPorts,
  scope: WorkspaceStorageScope,
  root: string
): Promise<ProjectFiles> {
  const paths = await ports.inventory.listFiles(scope, root);
  const prefix = root === '.' ? '' : root + '/';
  const inputs = packageInputPaths(paths, prefix);
  const files = new Map<string, string>();
  let bytes = 0;
  for (const relative of inputs) {
    const path = prefix + relative;
    const file = await ports.files.getFileContent(scope, path);
    bytes += Buffer.byteLength(file.content, 'utf8');
    if (bytes > maxInputBytes || file.path !== path)
      throw new DbtPackageInstallationError('invalid');
    files.set(relative, file.content);
  }
  return { root, prefix, paths, files };
}

function requestedOutputs(packages: readonly DbtLocalPackage[], lock: string): Map<string, string> {
  const outputs = new Map([[lockPath, lock]]);
  for (const pkg of packages) {
    for (const file of pkg.files) outputs.set(installed + pkg.name + '/' + file.path, file.content);
  }
  return outputs;
}

function verifyInstalledFiles(
  files: ReadonlyMap<string, string>,
  outputs: ReadonlyMap<string, string>
): void {
  for (const [path, content] of files) {
    if (path.startsWith(installed) && outputs.get(path) !== content)
      throw new DbtPackageInstallationError('conflict');
  }
}

export function prepareInstallation(
  project: ProjectFiles,
  packages: readonly DbtLocalPackage[],
  lock: string
): WorkspaceFileBatchMutation {
  const { files, prefix, paths, root } = project;
  const outputs = requestedOutputs(packages, lock);
  verifyInstalledFiles(files, outputs);
  const expectedInventory = { root, paths };
  const expectedFiles = [...new Set([...files.keys(), ...outputs.keys()])]
    .sort()
    .map((relative) => {
      const content = files.get(relative);
      const path = prefix + relative;
      return content === undefined
        ? { path }
        : { path, expectedContentSha256: sha256HexUtf8(content) };
    });
  const writes = [...outputs]
    .filter(([relative]) => !files.has(relative))
    .map(([relative, content]) => ({ path: prefix + relative, content }));
  const idempotencyKey =
    'dbt-install-' + sha256HexUtf8(jcsCanonicalize({ expectedInventory, expectedFiles, writes }));
  return { expectedInventory, expectedFiles, writes, deletes: [], idempotencyKey };
}
