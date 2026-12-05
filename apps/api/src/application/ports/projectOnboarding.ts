/**
 * Owned concern: define persistence inputs behind the ListProjects query and
 * CreateProject command. Public HTTP shapes live in @dvt/contracts.
 */
import type {
  ProjectCatalogIntegrityFinding,
  UpdateProjectDescriptionRequest,
  UpdateProjectDescriptionResponse,
  ProjectDescriptor,
  ProjectWorkspaceDescriptor,
} from '@dvt/contracts';

import type { AuthenticatedPrincipal, PrincipalRef } from '../../domain/auth/types.js';

import type { PrincipalGrantSnapshot } from './principalGrantRepository.js';

export interface CreateProjectCommand {
  readonly tenantId: string;
  readonly name: string;
  readonly description?: string;
  readonly initialEnvironmentId?: string;
  readonly idempotencyKey: string;
}

export interface PersistProjectCreationCommand extends CreateProjectCommand {
  readonly principal: PrincipalRef;
  readonly defaultEnvironmentId: string;
  readonly creatorProjectActions: readonly string[];
  readonly creatorWorkspaceActions: readonly string[];
}

export type CreateProjectOutcome =
  | {
      readonly kind: 'created' | 'replayed';
      readonly project: ProjectDescriptor;
      readonly defaultWorkspace: ProjectWorkspaceDescriptor;
    }
  | { readonly kind: 'tenant_not_granted' }
  | { readonly kind: 'action_not_granted' }
  | { readonly kind: 'duplicate_project_name' }
  | { readonly kind: 'idempotency_conflict' };

export interface GrantedProjectCatalog {
  readonly grantSnapshot: PrincipalGrantSnapshot | null;
  readonly tenantIds: readonly string[];
  readonly projects: readonly ProjectDescriptor[];
  readonly integrityFindings: readonly ProjectCatalogIntegrityFinding[];
}

export type UpdateProjectDescriptionCommand = Readonly<
  UpdateProjectDescriptionRequest & {
    tenantId: string;
    projectId: string;
  }
>;
export type UpdateProjectDescriptionOutcome =
  | { readonly kind: 'updated'; readonly receipt: UpdateProjectDescriptionResponse }
  | { readonly kind: 'forbidden' | 'project_not_found' | 'project_revision_conflict' };

export type CreateProjectEnvironmentCommand = Readonly<{
  tenantId: string;
  projectId: string;
  environmentId: string;
}>;

export type CreateProjectEnvironmentOutcome =
  | { readonly kind: 'created' | 'replayed'; readonly workspace: ProjectWorkspaceDescriptor }
  | { readonly kind: 'forbidden' | 'project_not_found' | 'environment_exists' };

export interface IProjectOnboardingRepository {
  migrate(): Promise<void>;
  createEnvironment(
    command: CreateProjectEnvironmentCommand & { principal: PrincipalRef },
    revalidateLockedGrants: (grants: PrincipalGrantSnapshot) => boolean
  ): Promise<CreateProjectEnvironmentOutcome>;
  updateProjectDescription(
    command: UpdateProjectDescriptionCommand & { principal: PrincipalRef },
    revalidateLockedGrants: (grants: PrincipalGrantSnapshot | null) => boolean
  ): Promise<UpdateProjectDescriptionOutcome>;
  listGrantedProjects(principal: AuthenticatedPrincipal): Promise<GrantedProjectCatalog>;
  createProject(
    command: PersistProjectCreationCommand,
    revalidateLockedGrants: (effectiveAccess: PrincipalGrantSnapshot) => boolean
  ): Promise<CreateProjectOutcome>;
}
