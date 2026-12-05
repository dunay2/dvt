/** Execute an authorized creation within the inspected project's explicit scope. */
import { CreateProjectEnvironmentRequestSchema } from '@dvt/contracts';
import type { FastifyInstance } from 'fastify';

import type { IAuthenticator } from '../../application/ports/auth.js';
import type { CreateProjectEnvironmentUseCase } from '../../application/services/createProjectEnvironmentUseCase.js';

import { authenticateHttpBearerRequest } from './httpBearerAuthentication.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

const rejection = {
  forbidden: [403, 'forbidden'],
  project_not_found: [404, 'not_found'],
  environment_exists: [409, 'conflict'],
} as const;

export function registerProjectEnvironmentRoute(
  app: FastifyInstance,
  deps: Readonly<{
    authenticator: IAuthenticator;
    useCase: Pick<CreateProjectEnvironmentUseCase, 'execute'>;
    rateLimit: { max: number; timeWindow: number };
  }>
): void {
  app.post<{ Params: { tenantId: string; projectId: string }; Body: unknown }>(
    RUNTIME_ROUTE_PATH.projectEnvironments,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const principal = await authenticateHttpBearerRequest(request, reply, deps.authenticator);
      if (principal == null) return;
      const tenantId = request.params.tenantId.trim();
      const projectId = request.params.projectId.trim();
      const parsed = CreateProjectEnvironmentRequestSchema.safeParse(request.body);
      if (!parsed.success || !tenantId || !projectId) {
        return reply.code(400).send({
          error: {
            type: 'bad_request',
            reason: 'invalid_project_environment',
          },
        });
      }
      const result = await deps.useCase.execute(principal, { tenantId, projectId, ...parsed.data });
      if (result.kind === 'created' || result.kind === 'replayed')
        return reply.code(result.kind === 'created' ? 201 : 200).send(result.workspace);
      const [status, type] = rejection[result.kind];
      return reply.code(status).send({ error: { type, reason: result.kind } });
    }
  );
}
