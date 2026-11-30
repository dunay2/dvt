/** Fetch the repository binding and installation catalog for the selected project. */
import {
  GitHubRepositoriesPageSchema,
  ProjectGitHubBindingSchema,
  ProjectGitHubBindingStateSchema,
  type BindProjectGitHubRepository,
  type ProjectDescriptor,
} from '@dvt/contracts';
import { createApiClient } from '../api/createApiClient';

export function projectGitHubService(project: Pick<ProjectDescriptor, 'tenantId' | 'projectId'>) {
  const client = createApiClient();
  const path = [
    '/projects',
    encodeURIComponent(project.tenantId),
    encodeURIComponent(project.projectId),
    'github',
  ].join('/');
  const options = { includeSessionHeaders: false };
  return {
    async state(signal: AbortSignal) {
      return ProjectGitHubBindingStateSchema.parse(
        await client.getJson(path, { ...options, signal })
      );
    },
    async repositories(installationId: string, page: number, signal: AbortSignal) {
      const query = new URLSearchParams({ installationId, page: String(page) });
      return GitHubRepositoriesPageSchema.parse(
        await client.getJson(path + '/repositories?' + query, { ...options, signal })
      );
    },
    async save(command: BindProjectGitHubRepository) {
      const response = await client.requestRaw(path, {
        ...options,
        method: 'PUT',
        jsonBody: command,
      });
      if (response.status === 409) return 'conflict';
      if (response.status === 403) return 'denied';
      if (response.status === 422) return 'unavailable';
      if (!response.ok) throw new Error('GitHub binding could not be saved.');
      return ProjectGitHubBindingSchema.parse(await response.json());
    },
  };
}
