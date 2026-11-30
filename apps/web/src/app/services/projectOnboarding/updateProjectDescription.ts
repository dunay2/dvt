/** Persist a project-wide description against the catalog revision the operator opened. */
import { UpdateProjectDescriptionResponseSchema, type ProjectDescriptor } from '@dvt/contracts';
import { createApiClient, type ApiClient } from '../api/createApiClient';

export async function updateProjectDescription(
  project: ProjectDescriptor,
  description: string,
  client: ApiClient = createApiClient()
) {
  const path = [
    '/projects',
    encodeURIComponent(project.tenantId),
    encodeURIComponent(project.projectId),
    'description',
  ].join('/');
  const response = await client.requestRaw(path, {
    method: 'PATCH',
    includeSessionHeaders: false,
    jsonBody: { description, expectedRevision: project.metadataRevision },
  });
  if (response.status === 409) return 'conflict';
  if (response.status === 403) return 'forbidden';
  if (!response.ok) throw new Error('Project metadata update failed');
  const receipt = UpdateProjectDescriptionResponseSchema.parse(await response.json());
  if (receipt.tenantId !== project.tenantId || receipt.projectId !== project.projectId)
    throw new Error('Unexpected project update receipt');
  return 'saved';
}
