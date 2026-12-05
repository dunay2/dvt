/** Create a scoped project environment and refresh the admitted workspace projection. */
import {
  ProjectWorkspaceDescriptorSchema,
  type CreateProjectEnvironmentRequest,
} from '@dvt/contracts';
import type { WorkspaceScopeIdentity } from '../../ports/workspaceScopeSelection';
import { createApiClient } from '../api/createApiClient';
import { resolveProtectedRouteSessionContext } from '../session/protectedRouteSessionContext';
import { sameWorkspaceScopeIdentity } from '../session/workspaceScopeSelectionPort';

export async function createProjectEnvironment(
  project: Pick<WorkspaceScopeIdentity, 'tenantId' | 'projectId'>,
  command: CreateProjectEnvironmentRequest,
  signal: AbortSignal
): Promise<void> {
  const api = createApiClient();
  const tenant = encodeURIComponent(project.tenantId);
  const id = encodeURIComponent(project.projectId);
  const workspace = ProjectWorkspaceDescriptorSchema.parse(
    await api.postJson<CreateProjectEnvironmentRequest, unknown>(
      `/projects/${tenant}/${id}/environments`,
      command,
      { includeSessionHeaders: false, signal }
    )
  );
  if (!sameWorkspaceScopeIdentity(workspace, { ...project, ...command }))
    throw new Error('Project environment receipt does not match the request');
  await resolveProtectedRouteSessionContext(api, { signal });
}
