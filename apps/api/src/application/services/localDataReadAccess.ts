/** Owned concern: open a workspace-scoped view lease for authorized LOCAL reads. */
import { WorkspaceGraphDraftScopeSchema } from '@dvt/contracts';

import { EnvironmentId, ProjectId, TenantId } from '../../domain/auth/types.js';
import { buildEnvironmentAccessScope } from '../ports/accessDecision.js';
import type { LocalDataOperationContext } from '../ports/localDataPlane.js';

import { LocalDataAuthorizationLease } from './localDataAuthorizationLease.js';

export class LocalDataReadError extends Error {
  public constructor(readonly code: 'INVALID_INPUT' | 'GENERATION_MISMATCH' | 'READ_FAILED') {
    super(`LOCAL generation read rejected: ${code}`);
    this.name = 'LocalDataReadError';
  }
}

export async function openLocalDataViewAccess(
  context: LocalDataOperationContext,
  dependencies: Parameters<typeof LocalDataAuthorizationLease.open>[1]
) {
  const parsedScope = WorkspaceGraphDraftScopeSchema.safeParse(context?.scope);
  if (!parsedScope.success) throw new LocalDataReadError('INVALID_INPUT');
  assertRequestId(context?.requestId);
  const scope = Object.freeze(parsedScope.data);
  const lease = await LocalDataAuthorizationLease.open(
    {
      principal: context.principal,
      requestId: context.requestId,
      operation: 'view',
      scope: buildEnvironmentAccessScope(
        TenantId.unsafe(scope.tenantId),
        ProjectId.unsafe(scope.projectId),
        EnvironmentId.unsafe(scope.environmentId)
      ),
    },
    dependencies
  );
  return { scope, lease };
}

function assertRequestId(value: unknown): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0)
    throw new LocalDataReadError('INVALID_INPUT');
}
