/** Project and installation authorization precedes each provider operation. */
import type {
  BindProjectGitHubRepository,
  GitHubRepositoriesPage,
  ProjectGitHubBinding,
  ProjectGitHubBindingState,
} from '@dvt/contracts';

import type { AuthenticatedPrincipal } from '../../domain/auth/types.js';
import type { IAccessDecisionService } from '../ports/accessDecision.js';
import {
  ProjectGitHubError,
  type IProjectGitHubBindingStore,
  type IProjectGitHubCatalog,
  type ProjectGitHubScope,
} from '../ports/projectGitHub.js';

import type { ListProjectsUseCase } from './listProjectsUseCase.js';
import { projectUpdateScope } from './projectOnboardingPolicy.js';

export class ProjectGitHubConfiguration {
  public constructor(
    private readonly store: IProjectGitHubBindingStore,
    private readonly github: IProjectGitHubCatalog,
    private readonly projects: Pick<ListProjectsUseCase, 'execute'>,
    private readonly access: Pick<IAccessDecisionService, 'decideFromSnapshot'>
  ) {}

  public async state(
    principal: AuthenticatedPrincipal,
    scope: ProjectGitHubScope
  ): Promise<ProjectGitHubBindingState> {
    const project = await this.visibleProject(principal, scope);
    const installations = this.github.installations(scope.tenantId);
    return {
      binding: await this.store.read(scope),
      configured: installations.length > 0,
      canManage: project.canUpdateProject === true,
      installations: project.canUpdateProject ? [...installations] : [],
    };
  }

  public async repositories(
    principal: AuthenticatedPrincipal,
    scope: ProjectGitHubScope,
    installationId: string,
    page: number
  ): Promise<GitHubRepositoriesPage> {
    await this.requireManage(principal, scope);
    return this.github.list(scope.tenantId, installationId, page);
  }

  public async bind(
    principal: AuthenticatedPrincipal,
    scope: ProjectGitHubScope,
    input: BindProjectGitHubRepository
  ): Promise<ProjectGitHubBinding> {
    await this.requireManage(principal, scope);
    const verified = await this.github.verify(scope.tenantId, input);
    return this.store.save(
      { scope, binding: verified, expected: input.expectedRevision, principal },
      (snapshot) =>
        this.access.decideFromSnapshot(principal, snapshot, projectUpdateScope(scope)).ok
    );
  }

  private async visibleProject(principal: AuthenticatedPrincipal, scope: ProjectGitHubScope) {
    const catalog = await this.projects.execute(principal, true);
    const project = catalog.projects.find(
      (item) => item.tenantId === scope.tenantId && item.projectId === scope.projectId
    );
    if (!project) throw new ProjectGitHubError('project_forbidden');
    return project;
  }

  private async requireManage(
    principal: AuthenticatedPrincipal,
    scope: ProjectGitHubScope
  ): Promise<void> {
    if (!(await this.visibleProject(principal, scope)).canUpdateProject)
      throw new ProjectGitHubError('project_forbidden');
  }
}
