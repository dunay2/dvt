/** Map protected Model SQL failures to public diagnostics and request correlation. */
import type { ModelSqlDiagnostic } from '@dvt/contracts';
import { DvtSubstraitPostgresProjectionError } from '@dvt/postgres-projection';
import { SubstraitAnalysisError } from '@dvt/substrait-analysis';
import type { FastifyReply } from 'fastify';

import {
  CanvasModelSqlAccessDeniedError,
  CanvasModelSqlUnavailableError,
} from '../../application/ports/canvasModelSql.js';
import { CanvasTransformDataSampleUnavailableError } from '../../application/ports/canvasTransformDataSample.js';
import { CanvasTransformProjectionUnavailableError } from '../../application/ports/canvasTransformSql.js';
import { DbtModelProducerAccessDeniedError } from '../../application/ports/dbtModelProducer.js';
import { WarehouseConnectionNotFoundError } from '../../application/ports/warehouseSourceImport.js';

import type { HttpResponseModel } from './httpErrorContract.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';

const failureTypes = {
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  422: 'unprocessable_entity',
  500: 'internal_server_error',
} as const;

const sampleQueryFailures = new Set([
  'query_failed',
  'full_join_predicate_unsupported',
  'invalid_text_representation',
]);

type SqlFailureDetails = Readonly<{
  diagnostics?: readonly ModelSqlDiagnostic[];
  sqlState?: string;
  input?: CanvasModelSqlUnavailableError['input'];
}>;

function failure(
  status: keyof typeof failureTypes,
  reason: string,
  details?: SqlFailureDetails
): HttpResponseModel {
  return {
    status,
    body: { error: { type: failureTypes[status], reason, details } },
  };
}

function unavailable(reason: string, details?: SqlFailureDetails) {
  if (reason === 'file_access_denied') return failure(403, HTTP_ERROR_REASON.modelSqlAccessDenied);
  const changed = reason === 'canvas_changed' || reason === 'stale_context';
  return failure(changed ? 409 : 422, reason, details);
}

function inaccessibleResource(error: unknown): HttpResponseModel | undefined {
  if (
    error instanceof CanvasModelSqlAccessDeniedError ||
    error instanceof DbtModelProducerAccessDeniedError
  ) {
    return failure(403, HTTP_ERROR_REASON.modelSqlAccessDenied);
  }
  if (error instanceof WarehouseConnectionNotFoundError)
    return failure(404, 'warehouse_connection_not_found');
  return undefined;
}

function classifyModelSqlError(error: unknown): HttpResponseModel {
  if (error instanceof CanvasModelSqlUnavailableError) {
    const { diagnostics, input } = error;
    return unavailable(
      error.code,
      input == null && diagnostics.length === 0 ? undefined : { diagnostics, input }
    );
  }
  if (
    error instanceof CanvasTransformProjectionUnavailableError ||
    error instanceof CanvasTransformDataSampleUnavailableError
  ) {
    return unavailable(error.reason);
  }
  if (
    error instanceof SubstraitAnalysisError ||
    error instanceof DvtSubstraitPostgresProjectionError
  )
    return failure(422, error.code);
  return inaccessibleResource(error) ?? failure(500, HTTP_ERROR_REASON.internalError);
}

export function sendModelSqlHttpResponse(reply: FastifyReply, response: HttpResponseModel) {
  const error = response.body['error'];
  if (typeof error !== 'object' || error === null)
    return httpErrorTranslation.respond(reply, response);
  const details =
    'details' in error && typeof error.details === 'object' ? error.details : undefined;
  return httpErrorTranslation.respond(reply, {
    ...response,
    body: {
      ...response.body,
      error: { ...error, details: { ...details, requestId: reply.request.id } },
    },
  });
}

export function respondModelSqlError(reply: FastifyReply, error: unknown) {
  if (
    error instanceof CanvasTransformDataSampleUnavailableError &&
    sampleQueryFailures.has(error.reason)
  ) {
    const { reason, sqlState } = error;
    reply.log.warn(
      { requestId: reply.request.id, reason, sqlState },
      'Model SQL preview execution failed'
    );
    return sendModelSqlHttpResponse(
      reply,
      failure(422, reason, sqlState ? { sqlState } : undefined)
    );
  }
  if (error instanceof CanvasModelSqlUnavailableError && error.contextRevision) {
    const { canvasId, transformNodeId } = reply.request.params as {
      canvasId: string;
      transformNodeId: string;
    };
    reply.log.warn(
      {
        requestId: reply.request.id,
        canvasId,
        transformNodeId,
        reason: error.code,
        ...error.contextRevision,
      },
      'Model SQL context changed'
    );
  }
  const response = classifyModelSqlError(error);
  if (response.status === 500)
    reply.log.error({ requestId: reply.request.id }, 'Unexpected Model SQL query failure');
  return sendModelSqlHttpResponse(reply, response);
}
