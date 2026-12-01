/** Verify the scoped execution target once and retain the same binding for output inspection. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';

import type {
  IDbtExecutionConnectionBindingVerifier,
  IDbtExecutionTargetResolver,
} from '../ports/dbtExecutionTarget.js';
import type { DbtModelOutputTarget } from '../ports/dbtModelOutputTypes.js';
import {
  WarehouseConnectionNotFoundError,
  type IWarehouseConnectionCatalog,
} from '../ports/warehouseSourceImport.js';
import type { WorkspaceStorageScope } from '../ports/workspaceFiles.js';

export async function resolveExecutionDiagnostics({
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
  connectionCatalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>;
  connectionLookups: Map<string, ReturnType<IWarehouseConnectionCatalog['getConnection']>>;
  onVerifiedTarget?: ((target: DbtModelOutputTarget) => void) | undefined;
}>): Promise<DbtProjectGraphProjection['diagnostics']> {
  if (analysisStatus !== 'valid') return [];

  if (adapterType === undefined) {
    return [
      {
        code: 'dbt_analysis_adapter_unknown',
        severity: 'error',
        message: 'The analyzed dbt project does not identify its adapter.',
      },
    ];
  }
  if (dbtVersion === undefined) {
    return [
      {
        code: 'dbt_analysis_version_unknown',
        severity: 'error',
        message: 'The analyzed dbt project does not identify its dbt version.',
      },
    ];
  }
  if (executionTarget === null) {
    return [
      {
        code: 'dbt_execution_target_unavailable',
        severity: 'error',
        message: 'No server-owned dbt execution target is configured for this environment.',
      },
    ];
  }
  if (executionTarget.adapter !== adapterType) {
    return [
      {
        code: 'dbt_execution_target_adapter_mismatch',
        severity: 'error',
        message: `The configured ${executionTarget.adapter} target cannot execute this ${adapterType} project.`,
      },
    ];
  }

  try {
    const connection = await getCatalogConnection(
      executionTarget.connectionRef.connectionId,
      scope,
      connectionCatalog,
      connectionLookups
    );
    if (
      connection.id !== executionTarget.connectionRef.connectionId ||
      connection.type !== executionTarget.connectionRef.provider
    ) {
      return [
        {
          code: 'dbt_execution_connection_invalid',
          severity: 'error',
          message:
            'The configured dbt execution connection does not match its workspace catalog entry.',
        },
      ];
    }
    if (
      connection.credentialRef === undefined ||
      !(await executionConnectionBindingVerifier.verify({
        runtimeCredentialRef: executionTarget.credentialRef,
        targetProfile: executionTarget.targetName,
        connectionCredentialRef: connection.credentialRef,
      }))
    ) {
      return [
        {
          code: 'dbt_execution_connection_binding_invalid',
          severity: 'error',
          message:
            'The configured dbt profile does not resolve to its governed workspace connection.',
        },
      ];
    }
    onVerifiedTarget?.({ database: connection.database, credentialRef: connection.credentialRef });
  } catch (error) {
    if (error instanceof WarehouseConnectionNotFoundError) {
      return [
        {
          code: 'dbt_execution_connection_missing',
          severity: 'error',
          message: 'The configured dbt execution connection is not available in this workspace.',
        },
      ];
    }
    throw error;
  }
  return [];
}

export async function getCatalogConnection(
  connectionId: string,
  scope: WorkspaceStorageScope,
  connectionCatalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>,
  connectionLookups?: Map<string, ReturnType<IWarehouseConnectionCatalog['getConnection']>>
): ReturnType<IWarehouseConnectionCatalog['getConnection']> {
  let connectionLookup = connectionLookups?.get(connectionId);
  if (connectionLookup === undefined) {
    connectionLookup = connectionCatalog.getConnection(scope, connectionId);
    connectionLookups?.set(connectionId, connectionLookup);
  }
  return connectionLookup;
}
