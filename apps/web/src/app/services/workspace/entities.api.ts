/** Keep transport failures and scope changes outside the Entity editor. */
import { EntityModelSchema, EntityRevisionSchema } from '@dvt/contracts';
import { EntityFailure, type EntityModelPort } from '../../ports/entities';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { ApiError, type ApiClient } from '../api/createApiClient';
import { sameWorkspaceScopeIdentity } from '../session/workspaceScopeSelectionPort';
import { readGrantedWorkspaceHttpScope } from './workspaceHttpScope';

function failure(error: unknown): EntityFailure {
  if (error instanceof EntityFailure) return error;
  if (!(error instanceof ApiError)) return new EntityFailure('unavailable');
  if (error.statusCode === 409) return new EntityFailure('conflict');
  if (error.statusCode === 400) return new EntityFailure('invalid');
  if (error.statusCode === 401 || error.statusCode === 403) return new EntityFailure('denied');
  return new EntityFailure('unavailable');
}

async function scoped<T>(scope: WorkspaceScope, request: (url: string) => Promise<T>): Promise<T> {
  try {
    const current = readGrantedWorkspaceHttpScope();
    if (!sameWorkspaceScopeIdentity(scope, current)) throw new EntityFailure('denied');
    const result = await request('/workspace/entities?' + new URLSearchParams(current).toString());
    if (!sameWorkspaceScopeIdentity(scope, readGrantedWorkspaceHttpScope()))
      throw new EntityFailure('denied');
    return result;
  } catch (error) {
    throw failure(error);
  }
}

export function createEntityModelPort(api: ApiClient): EntityModelPort {
  return {
    get: (scope, signal) =>
      scoped(scope, async (url) => EntityModelSchema.parse(await api.getJson(url, { signal }))),
    accept: (scope, command) =>
      scoped(scope, async (url) => EntityRevisionSchema.parse(await api.postJson(url, command))),
  };
}
