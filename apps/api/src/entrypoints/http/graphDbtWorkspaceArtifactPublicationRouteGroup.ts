/** Owned concern: compose the protected graph-derived dbt artifact publication rail. */
import type { FastifyInstance } from 'fastify';

import { NativeDbtPublication } from '../../application/services/graphDbtWorkspaceArtifactPublication/nativeDbtPublication.js';
import { PublishGraphDbtWorkspaceArtifactsCommand } from '../../application/services/graphDbtWorkspaceArtifactPublication/PublishGraphDbtWorkspaceArtifactsCommand.js';
import type { ResolveCanvasTransformProjection } from '../../application/services/resolveCanvasTransformProjection.js';
import { LocalWorkspaceFileBatchMutationGateway } from '../../infrastructure/workspaceFiles/LocalWorkspaceFileBatchMutationGateway.js';
import { LocalWorkspaceFileRepository } from '../../infrastructure/workspaceFiles/LocalWorkspaceFileRepository.js';
import { LocalWorkspaceRootInventory } from '../../infrastructure/workspaceFiles/LocalWorkspaceRootInventory.js';
import type { ProtectedRuntimeModule } from '../../modules/types.js';
import type { Env } from '../../plugins/env.js';

import { registerGraphDbtWorkspaceArtifactPublicationRoutes } from './graphDbtWorkspaceArtifactPublicationRoutes.js';

export function registerProtectedGraphDbtWorkspaceArtifactPublicationRouteGroup(
  app: FastifyInstance,
  options: Readonly<{
    env: Env;
    runtimeAuth: Pick<ProtectedRuntimeModule, 'authenticator' | 'authorizer'>;
    protectedModule: ProtectedRuntimeModule;
    projection: Pick<ResolveCanvasTransformProjection, 'execute'>;
  }>
): void {
  const command = new PublishGraphDbtWorkspaceArtifactsCommand(
    options.protectedModule.canvasAuthoringAuthorityPolicy,
    new LocalWorkspaceFileRepository({
      root: options.protectedModule.workspaceFilesRoot,
    }),
    new LocalWorkspaceFileBatchMutationGateway({
      root: options.protectedModule.workspaceFilesRoot,
    }),
    new NativeDbtPublication(
      options.projection,
      new LocalWorkspaceRootInventory(options.protectedModule.workspaceFilesRoot)
    )
  );

  registerGraphDbtWorkspaceArtifactPublicationRoutes(app, {
    ...options.runtimeAuth,
    command,
    rateLimit: {
      max: options.env.DVT_PROTECTED_RUNTIME_RATE_LIMIT_MAX,
      timeWindow: options.env.DVT_PROTECTED_RUNTIME_RATE_LIMIT_TIME_WINDOW_MS,
    },
  });
}
