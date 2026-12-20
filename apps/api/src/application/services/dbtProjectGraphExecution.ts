/** Verify the scoped execution target once and retain the same binding for output inspection. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';

import type {
  IDbtExecutionConnectionBindingVerifier,
  IDbtExecutionTargetResolver,
} from '../ports/dbtExecutionTarget.js';
import type { DbtModelOutputTarget } from '../ports/dbtModelOutputTypes.js';
import type { IWarehouseConnectionCatalog } from '../ports/warehouseSourceImport.js';
import type { WorkspaceStorageScope } from '../ports/workspaceFiles.js';

import {
  resolveDbtExecutionConnectionBinding,
  type DbtExecutionConnectionBinding,
} from './dbtExecutionConnectionBinding.js';

type ExecutionTarget = ReturnType<IDbtExecutionTargetResolver['resolve']>;
type Diagnostic = DbtProjectGraphProjection['diagnostics'][number];

export async function resolveProjectExecution({
  analysisStatus,
  adapterType,
  dbtVersion,
  executionTarget,
  executionConnectionBindingVerifier,
  scope,
  connectionCatalog,
  connectionLookups,
  onVerifiedTarget,
}: Readonly<{
  analysisStatus: 'valid' | 'invalid' | 'unavailable';
  adapterType?: string | undefined;
  dbtVersion?: string | undefined;
  executionTarget: ReturnType<IDbtExecutionTargetResolver['resolve']>;
  executionConnectionBindingVerifier: IDbtExecutionConnectionBindingVerifier;
  scope: WorkspaceStorageScope;
  connectionCatalog: Pick<IWarehouseConnectionCatalog, 'getConnection' | 'listConnections'>;
  connectionLookups: Map<string, ReturnType<IWarehouseConnectionCatalog['getConnection']>>;
  onVerifiedTarget?: ((target: DbtModelOutputTarget) => void) | undefined;
}>): Promise<{ target: ExecutionTarget; diagnostics: readonly Diagnostic[] }> {
  if (analysisStatus !== 'valid') return { target: executionTarget, diagnostics: [] };
  const profile = validateExecutionProfile(adapterType, dbtVersion, executionTarget);
  if ('diagnostic' in profile)
    return { target: executionTarget, diagnostics: [profile.diagnostic] };

  const binding = await resolveDbtExecutionConnectionBinding({
    catalog: connectionCatalog,
    verifier: executionConnectionBindingVerifier,
    scope,
    target: profile.target,
    connectionLookups,
  });
  if (binding.kind !== 'verified') {
    return { target: executionTarget, diagnostics: [bindingDiagnostics[binding.kind]] };
  }
  onVerifiedTarget?.({ database: binding.database, credentialRef: binding.credentialRef });
  return { target: binding.target, diagnostics: [] };
}

function validateExecutionProfile(
  adapterType: string | undefined,
  dbtVersion: string | undefined,
  target: ExecutionTarget
): { target: NonNullable<ExecutionTarget> } | { diagnostic: Diagnostic } {
  if (adapterType === undefined) {
    return {
      diagnostic: {
        code: 'dbt_analysis_adapter_unknown',
        severity: 'error',
        message: 'The analyzed dbt project does not identify its adapter.',
      },
    };
  }
  if (dbtVersion === undefined) {
    return {
      diagnostic: {
        code: 'dbt_analysis_version_unknown',
        severity: 'error',
        message: 'The analyzed dbt project does not identify its dbt version.',
      },
    };
  }
  if (target === null) {
    return {
      diagnostic: {
        code: 'dbt_execution_target_unavailable',
        severity: 'error',
        message: 'No server-owned dbt execution target is configured for this environment.',
      },
    };
  }
  if (target.adapter !== adapterType) {
    return {
      diagnostic: {
        code: 'dbt_execution_target_adapter_mismatch',
        severity: 'error',
        message: `The configured ${target.adapter} target cannot execute this ${adapterType} project.`,
      },
    };
  }
  return { target };
}

const bindingDiagnostics = {
  missing: {
    code: 'dbt_execution_connection_missing',
    severity: 'error',
    message: 'No warehouse connection in this workspace matches the configured dbt profile.',
  },
  invalid: {
    code: 'dbt_execution_connection_invalid',
    severity: 'error',
    message: 'The configured dbt execution connection does not match its workspace catalog entry.',
  },
  profile_mismatch: {
    code: 'dbt_execution_connection_binding_invalid',
    severity: 'error',
    message: 'The configured dbt profile does not resolve to its governed workspace connection.',
  },
  ambiguous: {
    code: 'dbt_execution_connection_ambiguous',
    severity: 'error',
    message:
      'Multiple warehouse connections match the dbt profile. Configure which connection dbt should use.',
  },
} satisfies Record<Exclude<DbtExecutionConnectionBinding['kind'], 'verified'>, Diagnostic>;
