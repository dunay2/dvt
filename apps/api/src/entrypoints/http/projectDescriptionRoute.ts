/** Adapt project description edits to the project-scoped metadata command. */
import { UpdateProjectDescriptionRequestSchema } from '@dvt/contracts';
import type { FastifyInstance } from 'fastify';

import type { IAuthenticator } from '../../application/ports/auth.js';
import type { UpdateProjectDescriptionUseCase } from '../../application/services/updateProjectDescriptionUseCase.js';

import { authenticateHttpBearerRequest } from './httpBearerAuthentication.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

const rejection = {
  forbidden: [403, 'forbidden'],
  project_not_found: [404, 'not_found'],
  project_revision_conflict: [409, 'conflict'],
} as const;

type RouteDeps = Readonly<{
  authenticator: IAuthenticator;
  updateProjectDescriptionUseCase: Pick<UpdateProjectDescriptionUseCase, 'execute'>;
  rateLimit: { max: number; timeWindow: number };
}>;
type RouteInput = { Params: { tenantId: string; projectId: string }; Body: unknown };

export function registerProjectDescriptionRoute(app: FastifyInstance, deps: RouteDeps) {
  app.patch<RouteInput>(
    RUNTIME_ROUTE_PATH.projectDescription,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const principal = await authenticateHttpBearerRequest(request, reply, deps.authenticator);
      if (principal === null) return;
      const scope = {
        tenantId: request.params.tenantId.trim(),
        projectId: request.params.projectId.trim(),
      };
      const parsed = UpdateProjectDescriptionRequestSchema.safeParse(request.body);
      if (!parsed.success || Object.values(scope).includes(''))
        return reply
          .code(400)
          .send({ error: { type: 'bad_request', reason: 'invalid_project_description' } });
      const result = await deps.updateProjectDescriptionUseCase.execute(principal, {
        ...scope,
        ...parsed.data,
      });
      if (result.kind === 'updated') return reply.code(200).send(result.receipt);
      const [status, type] = rejection[result.kind];
      return reply.code(status).send({ error: { type, reason: result.kind } });
    }
  );
}
