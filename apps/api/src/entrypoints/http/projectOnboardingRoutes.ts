/**
 * Owned concern: adapt authenticated project onboarding rails to HTTP.
 */
import { CreateProjectRequestSchema } from '@dvt/contracts';
import type { FastifyInstance, FastifyReply } from 'fastify';

import type { IAuthenticator } from '../../application/ports/auth.js';
import type {
  CreateProjectCommand,
  CreateProjectOutcome,
} from '../../application/ports/projectOnboarding.js';
import type { CreateProjectUseCase } from '../../application/services/createProjectUseCase.js';
import type { ListProjectsUseCase } from '../../application/services/listProjectsUseCase.js';

import { authenticateHttpBearerRequest } from './httpBearerAuthentication.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

type ProjectOnboardingRouteDeps = {
  readonly authenticator: IAuthenticator;
  readonly listProjectsUseCase: Pick<ListProjectsUseCase, 'execute'>;
  readonly createProjectUseCase: Pick<CreateProjectUseCase, 'execute'>;
  readonly rateLimit: { readonly max: number; readonly timeWindow: number };
};

export function registerProjectOnboardingRoutes(
  app: FastifyInstance,
  deps: ProjectOnboardingRouteDeps
): void {
  app.get<{ Querystring: { include?: string } }>(
    RUNTIME_ROUTE_PATH.projects,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const principal = await authenticateHttpBearerRequest(request, reply, deps.authenticator);
      if (principal === null) return;

      reply
        .code(200)
        .send(
          await deps.listProjectsUseCase.execute(principal, request.query.include === 'metadata')
        );
    }
  );

  app.post<{ Body: unknown }>(
    RUNTIME_ROUTE_PATH.projects,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const principal = await authenticateHttpBearerRequest(request, reply, deps.authenticator);
      if (principal === null) return;

      const parsed = parseCreateProjectRequest(request.body, request.headers['idempotency-key']);
      if (!parsed.ok) {
        reply.code(400).send({
          error: {
            type: 'bad_request',
            reason: parsed.reason,
          },
        });
        return;
      }

      const outcome = await deps.createProjectUseCase.execute(principal, parsed.command);
      sendCreationOutcome(reply, outcome);
    }
  );
}

function sendCreationOutcome(reply: FastifyReply, outcome: CreateProjectOutcome): void {
  switch (outcome.kind) {
    case 'created':
    case 'replayed':
      reply
        .code(outcome.kind === 'created' ? 201 : 200)
        .send({ project: outcome.project, defaultWorkspace: outcome.defaultWorkspace });
      return;
    case 'tenant_not_granted':
    case 'action_not_granted':
      reply.code(403).send({ error: { type: 'forbidden', reason: outcome.kind } });
      return;
    case 'duplicate_project_name':
    case 'idempotency_conflict':
      reply.code(409).send({ error: { type: 'conflict', reason: outcome.kind } });
  }
}

function parseCreateProjectRequest(
  body: unknown,
  idempotencyHeader: string | string[] | undefined
):
  | {
      readonly ok: true;
      readonly command: CreateProjectCommand;
    }
  | { readonly ok: false; readonly reason: string } {
  const idempotencyKey = Array.isArray(idempotencyHeader)
    ? idempotencyHeader[0]
    : idempotencyHeader;
  if (typeof idempotencyKey !== 'string' || idempotencyKey.trim().length === 0) {
    return { ok: false, reason: 'missing_idempotency_key' };
  }

  const parsedBody = CreateProjectRequestSchema.safeParse(body);
  if (!parsedBody.success) {
    return { ok: false, reason: 'invalid_create_project_request' };
  }

  return {
    ok: true,
    command: {
      tenantId: parsedBody.data.tenantId,
      name: parsedBody.data.name,
      ...(parsedBody.data.description === undefined
        ? {}
        : { description: parsedBody.data.description }),
      ...(parsedBody.data.initialEnvironmentId === undefined
        ? {}
        : { initialEnvironmentId: parsedBody.data.initialEnvironmentId }),
      idempotencyKey: idempotencyKey.trim(),
    },
  };
}
