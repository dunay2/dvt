/** Read the repositories granted to a tenant installation and verify a specific branch. */
import type { BindProjectGitHubRepository, GitHubRepositoriesPage } from '@dvt/contracts';
import { z } from 'zod';

import {
  ProjectGitHubError,
  type IProjectGitHubCatalog,
  type VerifiedRepository,
} from '../../application/ports/projectGitHub.js';

import { appJwt, type GitHubAppCredentials } from './githubAppCredentials.js';

const pageSize = 50;
const tokenSchema = z.object({ token: z.string().min(1) });
const repositoriesSchema = z.object({
  total_count: z.number().int().nonnegative(),
  repositories: z.array(
    z.object({
      id: z.number().int().positive().safe(),
      full_name: z.string().regex(/^[^/]+\/[^/]+$/u),
      default_branch: z.string().min(1),
    })
  ),
});

export class GitHubAppCatalog implements IProjectGitHubCatalog {
  public constructor(
    private readonly credentials?: GitHubAppCredentials,
    private readonly http: typeof globalThis.fetch = globalThis.fetch
  ) {}

  public installations(tenantId: string): readonly string[] {
    return this.credentials?.tenants.get(tenantId) ?? [];
  }

  public async list(
    tenantId: string,
    installationId: string,
    page: number
  ): Promise<GitHubRepositoriesPage> {
    const token = await this.token(tenantId, installationId);
    const result = await this.request(
      token,
      '/installation/repositories?per_page=' + pageSize + '&page=' + page,
      repositoriesSchema
    );
    return {
      repositories: result.repositories.map((repo) => ({
        id: String(repo.id),
        fullName: repo.full_name,
        defaultBranch: repo.default_branch,
      })),
      nextPage: page * pageSize < result.total_count ? page + 1 : null,
    };
  }

  public async verify(
    tenantId: string,
    input: BindProjectGitHubRepository
  ): Promise<VerifiedRepository> {
    const { installationId, repositoryId, branch } = input;
    const token = await this.token(tenantId, installationId, repositoryId);
    const page = await this.request(
      token,
      '/installation/repositories?per_page=1',
      repositoriesSchema
    );
    const [repository] = page.repositories;
    if (page.total_count !== 1 || String(repository?.id) !== repositoryId)
      throw new ProjectGitHubError('github_target_unavailable');
    const path = repository!.full_name.split('/').map(encodeURIComponent).join('/');
    const result = await this.request(
      token,
      '/repos/' + path + '/branches/' + encodeURIComponent(branch),
      z.object({ name: z.string() })
    );
    if (result.name !== branch) throw new ProjectGitHubError('github_target_unavailable');
    return { installationId, repositoryId, branch, fullName: repository!.full_name };
  }

  private async token(
    tenantId: string,
    installationId: string,
    repositoryId?: string
  ): Promise<string> {
    if (!this.credentials || this.installations(tenantId).length === 0)
      throw new ProjectGitHubError('github_not_configured');
    if (!this.installations(tenantId).includes(installationId))
      throw new ProjectGitHubError('project_forbidden');
    const result = await this.request(
      appJwt(this.credentials),
      '/app/installations/' + installationId + '/access_tokens',
      tokenSchema,
      {
        permissions: { contents: 'read' },
        ...(repositoryId ? { repository_ids: [Number(repositoryId)] } : {}),
      }
    );
    return result.token;
  }

  private async request<T>(
    token: string,
    path: string,
    schema: z.ZodType<T>,
    body?: object
  ): Promise<T> {
    try {
      const response = await this.http('https://api.github.com' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'DVT-Project-GitHub',
          'X-GitHub-Api-Version': '2026-03-10',
        },
        redirect: 'error',
        signal: globalThis.AbortSignal.timeout(10000),
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if ([403, 404, 422].includes(response.status))
        throw new ProjectGitHubError('github_target_unavailable');
      if (!response.ok) throw new ProjectGitHubError('github_service_unavailable');
      return schema.parse(await response.json());
    } catch (error) {
      if (error instanceof ProjectGitHubError) throw error;
      throw new ProjectGitHubError('github_service_unavailable');
    }
  }
}
