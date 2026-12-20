/** Connect the reviewed operator allowlist to one isolated native resolver. */
import { DbtProjectPackageApprovalSchema, type DbtProjectPackageApproval } from '@dvt/contracts';

import { InstallDbtProjectPackages } from '../../application/services/dbt/InstallDbtProjectPackages.js';
import { NODE_DBT_PROCESS_RUNNER } from '../../infrastructure/dbt/dbtAnalyzerProcess.js';
import { IsolatedDbtPackageInstallation } from '../../infrastructure/dbt/isolatedDbtPackageInstallation.js';
import { LocalWorkspaceFileBatchMutationGateway } from '../../infrastructure/workspaceFiles/LocalWorkspaceFileBatchMutationGateway.js';
import { LocalWorkspaceFileRepository } from '../../infrastructure/workspaceFiles/LocalWorkspaceFileRepository.js';
import { LocalWorkspaceRootInventory } from '../../infrastructure/workspaceFiles/LocalWorkspaceRootInventory.js';
import type { Env } from '../../plugins/env.js';

function readApprovals(raw: string | undefined): readonly DbtProjectPackageApproval[] {
  if (raw === undefined) return [];
  try {
    const approvals: unknown = JSON.parse(raw);
    return DbtProjectPackageApprovalSchema.array().parse(approvals);
  } catch {
    throw new Error('Invalid DVT_DBT_APPROVED_LOCAL_PACKAGES');
  }
}

export function buildDbtPackageInstaller(env: Env, root: string): InstallDbtProjectPackages {
  return new InstallDbtProjectPackages({
    approvals: readApprovals(env.DVT_DBT_APPROVED_LOCAL_PACKAGES),
    inventory: new LocalWorkspaceRootInventory(root),
    files: new LocalWorkspaceFileRepository({ root }),
    batchMutation: new LocalWorkspaceFileBatchMutationGateway({ root }),
    resolver: new IsolatedDbtPackageInstallation({
      executable: env.DVT_DBT_ANALYZER_BIN,
      timeoutMs: env.DVT_DBT_ANALYZER_TIMEOUT_MS,
      maxOutputBytes: env.DVT_DBT_ANALYZER_MAX_OUTPUT_BYTES,
      runner: NODE_DBT_PROCESS_RUNNER,
    }),
  });
}
