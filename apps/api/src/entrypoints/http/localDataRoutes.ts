/** Adapt protected LOCAL capture, catalogue and exact-generation queries to HTTP. */
import { LocalDataPreviewPageRequestV1Schema, MAX_LOCAL_DATA_PREVIEW_ROWS } from '@dvt/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import type { IAuthenticator } from '../../application/ports/auth.js';
import type {
  ICaptureLocalDataset,
  LocalDataCaptureRuntime,
} from '../../application/ports/localDataAcquisition.js';
import type { LocalDataOperationContext } from '../../application/ports/localDataPlane.js';
import { LocalDataAuthorizationError } from '../../application/services/localDataAuthorizationLease.js';
import { LocalDataCaptureError } from '../../application/services/localDataCapturePolicy.js';
import { LocalDataReadError } from '../../application/services/localDataReadAccess.js';

import { extractBearerToken } from './extractBearerToken.js';
import { createHttpErrorResponse, HTTP_ERROR_TYPE, sendHttpResponse } from './httpErrorContract.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import {
  parseIntWithDefault,
  parseRequiredEnvironmentScope,
  type EnvironmentScopeQuery,
} from './routeParserPrimitives.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

type Dependencies = Readonly<{
  authenticator: IAuthenticator;
  localData?: LocalDataCaptureRuntime;
}>;
type BaseRoute = { Querystring: EnvironmentScopeQuery };
type CaptureReceiptRoute = {
  Querystring: EnvironmentScopeQuery & { localDatasetId: string };
  Params: { captureId: string };
};
type PreviewRoute = {
  Querystring: EnvironmentScopeQuery & { limit?: string; offset?: string };
  Params: { localDatasetId: string; generationId: string };
};

export function registerLocalDataRoutes(
  app: FastifyInstance,
  { authenticator, localData }: Dependencies,
  rateLimit: Readonly<{ max: number; timeWindow: number }>
): void {
  if (localData === undefined) return;
  const options = { config: { rateLimit } };
  const run = respondToLocalDataRequest.bind(undefined, authenticator);
  const metadata = localData.readLocalDataGenerationMetadata;

  app.get<BaseRoute>(RUNTIME_ROUTE_PATH.localDataDatasets, options, (request, reply) =>
    run(request, reply, (context) => metadata.listHeads(context))
  );
  app.post<BaseRoute>(RUNTIME_ROUTE_PATH.localDataCaptures, options, (request, reply) =>
    run(request, reply, (context) =>
      captureWhileConnected(localData.captureLocalDataset, request, reply, context)
    )
  );
  app.get<CaptureReceiptRoute>(RUNTIME_ROUTE_PATH.localDataCapture, options, (request, reply) =>
    run(request, reply, (context) =>
      metadata.readCapture(context, {
        localDatasetId: request.query.localDatasetId,
        captureId: request.params.captureId,
      })
    )
  );
  app.get<PreviewRoute>(RUNTIME_ROUTE_PATH.localDataGenerationPage, options, (request, reply) =>
    run(request, reply, async (context) => {
      const page = LocalDataPreviewPageRequestV1Schema.safeParse({
        ...request.params,
        limit: parseIntWithDefault(request.query.limit, MAX_LOCAL_DATA_PREVIEW_ROWS),
        offset: parseIntWithDefault(request.query.offset, 0),
      });
      if (!page.success) throw new LocalDataReadError('INVALID_INPUT');
      const result = await localData.previewLocalDataGeneration.readPage(context, page.data);
      return result === null
        ? null
        : {
            generation: result.generation,
            rows: result.rows.map((row) =>
              row.map((cell) => (cell === null ? null : String(cell)))
            ),
          };
    })
  );
}

async function captureWhileConnected(
  command: ICaptureLocalDataset,
  request: FastifyRequest,
  reply: FastifyReply,
  context: LocalDataOperationContext
) {
  const controller = new globalThis.AbortController();
  const cancel = () => controller.abort();
  reply.raw.once('close', cancel);
  try {
    return await command.execute(request.body, context, controller.signal);
  } finally {
    reply.raw.off('close', cancel);
  }
}

async function respondToLocalDataRequest(
  authenticator: IAuthenticator,
  request: FastifyRequest<BaseRoute>,
  reply: FastifyReply,
  operation: (context: LocalDataOperationContext) => Promise<unknown>
): Promise<void> {
  reply.header('Cache-Control', 'no-store');
  const scope = parseRequiredEnvironmentScope(request.query);
  if (!scope.ok) return sendHttpResponse(reply, httpErrorTranslation.parse.issue(scope.issue));
  const authentication = await authenticator.authenticateBearerToken(
    extractBearerToken(request.headers.authorization)
  );
  if (!authentication.ok)
    return sendHttpResponse(reply, httpErrorTranslation.auth.unauthenticated(authentication.code));
  try {
    const result = await operation({
      scope: {
        tenantId: scope.value.tenantId.value,
        projectId: scope.value.projectId.value,
        environmentId: scope.value.environmentId.value,
      },
      principal: authentication.principal,
      requestId: request.id,
    });
    if (result === null)
      return rejectLocalData(reply, HTTP_ERROR_TYPE.notFound, 'local_data_generation_not_found');
    reply.send(result);
  } catch (error) {
    respondWithLocalDataError(reply, error);
  }
}

function respondWithLocalDataError(reply: FastifyReply, error: unknown): void {
  if (error instanceof LocalDataAuthorizationError) {
    return rejectLocalData(reply, HTTP_ERROR_TYPE.forbidden, 'local_data_denied');
  }
  if (error instanceof LocalDataReadError || error instanceof LocalDataCaptureError) {
    const status = localFailureStatus(error.code);
    const column = error instanceof LocalDataCaptureError ? error.diagnostic?.column : undefined;
    return rejectLocalData(reply, status, `local_data_${error.code.toLowerCase()}`, column);
  }
  return rejectLocalData(reply, HTTP_ERROR_TYPE.serviceUnavailable, 'local_data_unavailable');
}

function localFailureStatus(code: string) {
  if (code === 'INVALID_INPUT') return HTTP_ERROR_TYPE.badRequest;
  if (['SOURCE_READ', 'CLEANUP_FAILED', 'STORAGE'].includes(code))
    return HTTP_ERROR_TYPE.serviceUnavailable;
  return HTTP_ERROR_TYPE.unprocessable;
}

function rejectLocalData(
  reply: FastifyReply,
  type: Parameters<typeof createHttpErrorResponse>[0]['type'],
  reason: string,
  column?: string
): void {
  sendHttpResponse(
    reply,
    createHttpErrorResponse({ type, reason, ...(column ? { target: column } : {}) })
  );
}
