/** Adapt the protected, project-scoped GitHub management rails. */
import { BindProjectGitHubRepositorySchema, isGitHubId } from '@dvt/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { IAuthenticator } from '../../application/ports/auth.js';
import {
  ProjectGitHubError,
  type ProjectGitHubScope,
} from '../../application/ports/projectGitHub.js';
import type { ProjectGitHubConfiguration } from '../../application/services/ProjectGitHubConfiguration.js';
import type { AuthenticatedPrincipal } from '../../domain/auth/types.js';

import { authenticateHttpBearerRequest } from './httpBearerAuthentication.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

const repositoryPage = z
  .object({
    installationId: z.string().refine(isGitHubId),
    page: z.coerce.number().int().min(1).max(1000000).default(1),
  })
  .strict();
const failureStatus = {
  project_forbidden: 403,
  github_not_configured: 503,
  github_target_unavailable: 422,
  github_service_unavailable: 503,
  revision_conflict: 409,
} as const;
type GitHubRequest = FastifyRequest<{ Params: ProjectGitHubScope }>;
type Dependencies = Readonly<{
  authenticator: IAuthenticator;
  service: Pick<ProjectGitHubConfiguration, 'state' | 'repositories' | 'bind'>;
  rateLimit: { max: number; timeWindow: number };
}>;

export function registerProjectGitHubRoutes(app: FastifyInstance, deps: Dependencies): void {
  const options = { config: { rateLimit: deps.rateLimit } };
  const authorize =
    (
      run: (
        principal: AuthenticatedPrincipal,
        request: GitHubRequest,
        reply: FastifyReply
      ) => Promise<unknown>
    ) =>
    async (request: GitHubRequest, reply: FastifyReply) => {
      const principal = await authenticateHttpBearerRequest(request, reply, deps.authenticator);
      if (!principal) return;
      try {
        return await run(principal, request, reply);
      } catch (error) {
        if (!(error instanceof ProjectGitHubError)) throw error;
        return reply.code(failureStatus[error.reason]).send({ error: { reason: error.reason } });
      }
    };
  app.get(
    RUNTIME_ROUTE_PATH.projectGitHub,
    options,
    authorize((principal, request) => deps.service.state(principal, request.params))
  );
  app.get(
    RUNTIME_ROUTE_PATH.projectGitHubRepositories,
    options,
    authorize(async (principal, request, reply) => {
      const query = repositoryPage.safeParse(request.query);
      if (!query.success)
        return reply.code(400).send({ error: { reason: 'invalid_github_request' } });
      return deps.service.repositories(
        principal,
        request.params,
        query.data.installationId,
        query.data.page
      );
    })
  );
  app.put(
    RUNTIME_ROUTE_PATH.projectGitHub,
    options,
    authorize(async (principal, request, reply) => {
      const input = BindProjectGitHubRepositorySchema.safeParse(request.body);
      if (!input.success)
        return reply.code(400).send({ error: { reason: 'invalid_github_request' } });
      return deps.service.bind(principal, request.params, input.data);
    })
  );
}
