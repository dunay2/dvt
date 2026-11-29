/**
 * Owned concern: execute the authenticated ListProjects query.
 */
import type { ProjectOnboardingCatalog } from '@dvt/contracts';

import { TenantId, type AuthenticatedPrincipal } from '../../domain/auth/types.js';
import type { IAccessDecisionService } from '../ports/accessDecision.js';
import type { IProjectOnboardingRepository } from '../ports/projectOnboarding.js';

import { PROJECT_ONBOARDING_POLICY, projectUpdateScope } from './projectOnboardingPolicy.js';

export class ListProjectsUseCase {
  public constructor(
    private readonly repository: IProjectOnboardingRepository,
    private readonly accessDecisions: Pick<IAccessDecisionService, 'decideManyFromSnapshot'>
  ) {}

  public async execute(
    principal: AuthenticatedPrincipal,
    includeMetadata = false
  ): Promise<ProjectOnboardingCatalog> {
    const catalog = await this.repository.listGrantedProjects(principal);
    const decisions = this.accessDecisions.decideManyFromSnapshot(
      principal,
      catalog.grantSnapshot,
      [
        ...catalog.tenantIds.map((tenantId) => ({
          resource: 'tenant' as const,
          tenantId: TenantId.unsafe(tenantId),
          action: PROJECT_ONBOARDING_POLICY.createAction,
        })),
        ...(includeMetadata ? catalog.projects.map(projectUpdateScope) : []),
      ]
    );

    return {
      tenants: catalog.tenantIds.map((tenantId, index) => ({
        tenantId,
        canCreateProject: decisions[index]?.ok === true,
      })),
      projects: catalog.projects.map(
        ({ tenantId, projectId, name, environmentIds, description, metadataRevision }, index) => ({
          tenantId,
          projectId,
          name,
          environmentIds,
          ...(includeMetadata
            ? {
                description,
                metadataRevision,
                canUpdateProject: decisions[catalog.tenantIds.length + index]?.ok === true,
              }
            : {}),
        })
      ),
      integrityFindings: catalog.integrityFindings,
    };
  }
}
