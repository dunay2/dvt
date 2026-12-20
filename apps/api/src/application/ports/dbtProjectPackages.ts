/** Boundaries of an explicit dbt package installation. */
import type { DbtProjectPackageApproval } from '@dvt/contracts';

import type { IDbtProjectRootInventoryPort } from './dbtProjectRootRelocation.js';
import type {
  IWorkspaceFileBatchMutationPort,
  IWorkspaceFileRepository,
} from './workspaceFiles.js';

export type DbtLocalPackage = Readonly<{
  name: string;
  version: string;
  files: readonly Readonly<{ path: string; content: string }>[];
}>;

export interface IDbtPackageResolverPort {
  inspect(files: ReadonlyMap<string, string>): readonly DbtLocalPackage[];
  resolve(packages: readonly DbtLocalPackage[], existingLock?: string): Promise<string>;
}

export type DbtPackageInstallationPorts = Readonly<{
  inventory: Pick<IDbtProjectRootInventoryPort, 'listFiles'>;
  files: Pick<IWorkspaceFileRepository, 'getFileContent'>;
  batchMutation: IWorkspaceFileBatchMutationPort;
  resolver: IDbtPackageResolverPort;
  approvals: readonly DbtProjectPackageApproval[];
}>;

export class DbtPackageInstallationError extends Error {
  public constructor(readonly reason: 'invalid' | 'unapproved' | 'unavailable' | 'conflict') {
    super('dbt_package_installation_' + reason);
    this.name = 'DbtPackageInstallationError';
  }
}
