/** Owned concern: adapt first-use project onboarding to protected runtime project rails. */
import {
  CreateProjectResponseSchema,
  ProjectOnboardingCatalogSchema,
  type CreateProjectRequest,
  type CreateProjectResponse,
  type ProjectDescriptor,
  type ProjectOnboardingCatalog,
  type ProjectWorkspaceDescriptor,
} from '@dvt/contracts';

import { type ApiClient, createApiClient } from '../api/createApiClient';
import { createBrowserIdempotencyKey } from '../idempotency/createBrowserIdempotencyKey';

export type {
  CreateProjectResponse,
  ProjectDescriptor,
  ProjectOnboardingCatalog,
  ProjectWorkspaceDescriptor as EffectiveProjectWorkspaceContext,
};

export type ProjectOnboardingService = {
  listProjects: () => Promise<ProjectOnboardingCatalog>;
  createProject: (command: CreateProjectRequest) => Promise<CreateProjectResponse>;
};

type ProjectOnboardingServiceDeps = {
  readonly includeMetadata?: boolean;
  readonly createIdempotencyKey?: () => string;
};

export function createProjectOnboardingService(
  apiClient: ApiClient = createApiClient(),
  deps: ProjectOnboardingServiceDeps = {}
): ProjectOnboardingService {
  const createIdempotencyKey =
    deps.createIdempotencyKey ?? (() => createBrowserIdempotencyKey('project'));

  let pending: { fingerprint: string; key: string } | undefined;
  async function createProject(command: CreateProjectRequest): Promise<CreateProjectResponse> {
    const description = command.description?.trim();
    const payload = {
      tenantId: command.tenantId,
      name: command.name.trim(),
      ...(description ? { description } : {}),
      ...(command.initialEnvironmentId === undefined
        ? {}
        : { initialEnvironmentId: command.initialEnvironmentId }),
    };
    const fingerprint = JSON.stringify(payload);
    if (pending?.fingerprint !== fingerprint)
      pending = { fingerprint, key: createIdempotencyKey() };
    const attempt = pending;
    const response = CreateProjectResponseSchema.parse(
      await apiClient.postJson<CreateProjectRequest, unknown>('/projects', payload, {
        headers: { 'Idempotency-Key': attempt.key },
        includeSessionHeaders: false,
      })
    );
    if (pending === attempt) pending = undefined;
    return response;
  }

  return {
    listProjects: async () =>
      ProjectOnboardingCatalogSchema.parse(
        await apiClient.getJson<unknown>(
          deps.includeMetadata ? '/projects?include=metadata' : '/projects',
          {
            includeSessionHeaders: false,
          }
        )
      ),
    createProject,
  };
}
