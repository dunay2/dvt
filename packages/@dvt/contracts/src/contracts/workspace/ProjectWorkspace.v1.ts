/**
 * Owned concern: version the public project admission, catalog, and effective
 * workspace context shapes shared by API and browser.
 *
 * @baseline ADR-0062: Server-owned granted workspace context and default
 * @decision The server owns granted workspace truth through one strict shared contract.
 * @consequence Browser persistence remains a projection and cannot invent project authority.
 * @version 1.0.0
 */
import { z } from 'zod';

const NonBlankStringSchema = z.string().trim().min(1);

export const PROJECT_DESCRIPTION_MAX_LENGTH = 2_000;
const DescriptionSchema = z.string().trim().max(PROJECT_DESCRIPTION_MAX_LENGTH);
const MetadataRevisionSchema = z.number().int().nonnegative().safe();

export const PROJECT_WORKSPACE_CONTRACT_VERSION = 'project-workspace.v1';
export const PROJECT_ONBOARDING_DEFAULT_ENVIRONMENT_ID = 'dev';
export const ProjectEnvironmentIdSchema = NonBlankStringSchema.max(64).regex(
  /^[A-Za-z0-9][A-Za-z0-9._-]*$/u
);

export const ProjectWorkspaceDescriptorSchema = z
  .object({
    tenantId: NonBlankStringSchema,
    projectId: NonBlankStringSchema,
    projectName: NonBlankStringSchema,
    environmentId: NonBlankStringSchema,
  })
  .strict();

export const ProjectOnboardingTenantSchema = z
  .object({
    tenantId: NonBlankStringSchema,
    canCreateProject: z.boolean(),
  })
  .strict();

export const ProjectDescriptorSchema = z
  .object({
    tenantId: NonBlankStringSchema,
    projectId: NonBlankStringSchema,
    name: NonBlankStringSchema,
    environmentIds: z.array(NonBlankStringSchema).readonly(),
    description: DescriptionSchema.optional(),
    metadataRevision: MetadataRevisionSchema.optional(),
    canUpdateProject: z.boolean().optional(),
  })
  .strict();

export const ProjectCatalogIntegrityFindingSchema = z
  .object({
    kind: z.literal('missing_project_record'),
    tenantId: NonBlankStringSchema,
    projectId: NonBlankStringSchema,
  })
  .strict();

export const ProjectOnboardingCatalogSchema = z
  .object({
    tenants: z.array(ProjectOnboardingTenantSchema).readonly(),
    projects: z.array(ProjectDescriptorSchema).readonly(),
    integrityFindings: z.array(ProjectCatalogIntegrityFindingSchema).readonly(),
  })
  .strict();

export const CreateProjectRequestSchema = z
  .object({
    tenantId: NonBlankStringSchema,
    name: NonBlankStringSchema,
    description: DescriptionSchema.optional(),
    initialEnvironmentId: ProjectEnvironmentIdSchema.optional(),
  })
  .strict();

export const CreateProjectEnvironmentRequestSchema = z
  .object({ environmentId: ProjectEnvironmentIdSchema })
  .strict();

export type CreateProjectEnvironmentRequest = z.infer<typeof CreateProjectEnvironmentRequestSchema>;

export const UpdateProjectDescriptionRequestSchema = z
  .object({
    description: DescriptionSchema,
    expectedRevision: MetadataRevisionSchema,
  })
  .strict();

export const UpdateProjectDescriptionResponseSchema = z
  .object({
    tenantId: NonBlankStringSchema,
    projectId: NonBlankStringSchema,
    description: DescriptionSchema,
    metadataRevision: MetadataRevisionSchema,
  })
  .strict();

export type UpdateProjectDescriptionRequest = z.infer<typeof UpdateProjectDescriptionRequestSchema>;
export type UpdateProjectDescriptionResponse = z.infer<
  typeof UpdateProjectDescriptionResponseSchema
>;

export const CreateProjectResponseSchema = z
  .object({
    project: ProjectDescriptorSchema,
    defaultWorkspace: ProjectWorkspaceDescriptorSchema,
  })
  .strict();

export const WorkspaceContextResponseSchema = z
  .object({
    defaultWorkspace: ProjectWorkspaceDescriptorSchema,
    availableWorkspaces: z.array(ProjectWorkspaceDescriptorSchema).readonly(),
    deploymentScope: z
      .object({
        targetAdapter: z.literal('temporal'),
        availableTargetAdapters: z.array(z.literal('temporal')).readonly(),
      })
      .strict(),
  })
  .strict();

export type ProjectWorkspaceDescriptor = z.infer<typeof ProjectWorkspaceDescriptorSchema>;
export type ProjectOnboardingTenant = z.infer<typeof ProjectOnboardingTenantSchema>;
export type ProjectDescriptor = z.infer<typeof ProjectDescriptorSchema>;
export type ProjectCatalogIntegrityFinding = z.infer<typeof ProjectCatalogIntegrityFindingSchema>;
export type ProjectOnboardingCatalog = z.infer<typeof ProjectOnboardingCatalogSchema>;
export type CreateProjectRequest = z.infer<typeof CreateProjectRequestSchema>;
export type CreateProjectResponse = z.infer<typeof CreateProjectResponseSchema>;
export type WorkspaceContextResponse = z.infer<typeof WorkspaceContextResponseSchema>;
