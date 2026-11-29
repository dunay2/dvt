/** Project-owned repository binding and installation-scoped GitHub queries. */
import type {
  BindProjectGitHubRepository,
  GitHubRepositoriesPage,
  ProjectGitHubBinding,
} from '@dvt/contracts';

import type { PrincipalRef } from '../../domain/auth/types.js';

import type { PrincipalGrantSnapshot } from './principalGrantRepository.js';

export type ProjectGitHubScope = Readonly<{ tenantId: string; projectId: string }>;
export type VerifiedRepository = Omit<ProjectGitHubBinding, 'revision'>;

export type SaveProjectGitHubBinding = Readonly<{
  scope: ProjectGitHubScope;
  binding: VerifiedRepository;
  expected: number;
  principal: PrincipalRef;
}>;

export interface IProjectGitHubBindingStore {
  read(scope: ProjectGitHubScope): Promise<ProjectGitHubBinding | null>;
  save(
    command: SaveProjectGitHubBinding,
    authorize: (snapshot: PrincipalGrantSnapshot | null) => boolean
  ): Promise<ProjectGitHubBinding>;
}

export interface IProjectGitHubCatalog {
  installations(tenantId: string): readonly string[];
  list(tenantId: string, installationId: string, page: number): Promise<GitHubRepositoriesPage>;
  verify(tenantId: string, input: BindProjectGitHubRepository): Promise<VerifiedRepository>;
}

export type ProjectGitHubFailure =
  | 'project_forbidden'
  | 'github_not_configured'
  | 'github_target_unavailable'
  | 'github_service_unavailable'
  | 'revision_conflict';
export class ProjectGitHubError extends Error {
  public constructor(public readonly reason: ProjectGitHubFailure) {
    super(reason);
  }
}
