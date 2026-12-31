/** Install only operator-approved dbt packages in the authorized project. */
import {
  DbtProjectPackagesReceiptSchema,
  InstallDbtProjectPackagesCommandSchema,
  type DbtProjectPackageApproval,
  type DbtProjectPackagesReceipt,
  type InstallDbtProjectPackagesCommand,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import {
  DbtPackageInstallationError,
  type DbtLocalPackage,
  type DbtPackageInstallationPorts,
} from '../../ports/dbtProjectPackages.js';
import {
  InvalidWorkspaceFileBatchMutationError,
  InvalidWorkspacePathError,
  type WorkspaceStorageScope,
} from '../../ports/workspaceFiles.js';

import { prepareInstallation, readPackageInputs } from './dbtPackageContents.js';

function requireApproval(
  pkg: DbtLocalPackage,
  approvals: readonly DbtProjectPackageApproval[]
): DbtProjectPackageApproval {
  const entries = pkg.files
    .map((file) => [file.path, sha256HexUtf8(file.content)] as const)
    .sort(([a], [b]) => (a < b ? -1 : Number(a > b)));
  const sha256 = sha256HexUtf8(jcsCanonicalize(entries));
  const accepted = approvals.find(
    (item) => item.name === pkg.name && item.version === pkg.version && item.sha256 === sha256
  );
  if (!accepted) throw new DbtPackageInstallationError('unapproved');
  return accepted;
}

function installationError(error: unknown): DbtPackageInstallationError {
  if (error instanceof DbtPackageInstallationError) return error;
  if (
    error instanceof InvalidWorkspacePathError ||
    error instanceof InvalidWorkspaceFileBatchMutationError
  )
    return new DbtPackageInstallationError('invalid');
  return new DbtPackageInstallationError('unavailable');
}

export class InstallDbtProjectPackages {
  public constructor(private readonly ports: DbtPackageInstallationPorts) {}

  public async execute(
    scope: WorkspaceStorageScope,
    command: InstallDbtProjectPackagesCommand
  ): Promise<DbtProjectPackagesReceipt> {
    const parsed = InstallDbtProjectPackagesCommandSchema.safeParse(command);
    if (!parsed.success) throw new DbtPackageInstallationError('invalid');
    if (!this.ports.approvals.length) throw new DbtPackageInstallationError('unapproved');
    try {
      return await this.install(scope, parsed.data.projectRoot);
    } catch (error) {
      throw installationError(error);
    }
  }

  private async install(
    scope: WorkspaceStorageScope,
    projectRoot: string
  ): Promise<DbtProjectPackagesReceipt> {
    const { resolver, approvals, batchMutation } = this.ports;
    const project = await readPackageInputs(this.ports, scope, projectRoot);
    const packages = resolver.inspect(project.files);
    const approved = packages.map((pkg) => requireApproval(pkg, approvals));
    const lock = await resolver.resolve(packages, project.files.get('package-lock.yml'));
    const batch = prepareInstallation(project, packages, lock);
    const receipt = DbtProjectPackagesReceiptSchema.parse({
      schemaVersion: 'dbt-project-packages-receipt.v1',
      projectRoot,
      disposition: batch.writes.length ? 'installed' : 'unchanged',
      packages: approved,
      lockSha256: sha256HexUtf8(lock),
    });
    const result = await batchMutation.apply(scope, batch);
    if (result.kind === 'conflict') throw new DbtPackageInstallationError('conflict');
    return receipt;
  }
}
