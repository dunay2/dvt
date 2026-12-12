/**
 * Owned concern: translation of parse/auth/start-run/engine outcomes into the
 * canonical HTTP error envelope, excluding runtime-domain error classification.
 */
import { START_RUN_PLAN_REJECTION_CODE } from '@dvt/contracts';
import { START_RUN_RESULT_KIND, type StartRunResult } from '@dvt/contracts';

import type { DeniedReason } from '../../application/ports/accessDecision.js';
import type { AuthenticationFailureCode } from '../../application/ports/auth.js';
import {
  START_RUN_ENGINE_ERROR_KIND,
  type StartRunEngineError,
} from '../../application/ports/startRunEngineError.js';

import {
  createHttpErrorResponse,
  HTTP_ERROR_TYPE,
  HTTP_HEADER,
  normalizeHttpErrorReason,
  type HttpResponseModel,
} from './httpErrorContract.js';
import { compactHttpErrorDetails, withOptionalHttpErrorDetails } from './httpErrorDetails.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import type { RouteParseIssue } from './routeParseIssue.js';

export function mapRouteParseIssue(issue: RouteParseIssue): HttpResponseModel {
  return createHttpErrorResponse({
    type: issue.type,
    reason: issue.reason,
    ...(issue.target === undefined ? {} : { target: issue.target }),
    ...(issue.details === undefined ? {} : { details: issue.details }),
  });
}

export function mapStartRunResult(result: StartRunResult): HttpResponseModel {
  switch (result.kind) {
    case START_RUN_RESULT_KIND.accepted:
      return {
        status: 202,
        body: { runId: result.runId, accepted: result.accepted },
      };
    case START_RUN_RESULT_KIND.duplicate:
      return {
        status: 202,
        body: {
          runId: result.runId,
          accepted: result.accepted,
          duplicate: true,
          duplicateOf: result.duplicateOf,
        },
      };
    case START_RUN_RESULT_KIND.tenantBackpressure:
      return createHttpErrorResponse({
        type: HTTP_ERROR_TYPE.rateLimited,
        reason: result.code,
        headers: { [HTTP_HEADER.retryAfter]: String(result.retryAfterSeconds) },
      });
    case START_RUN_RESULT_KIND.systemBackpressure:
      return createHttpErrorResponse({
        type: HTTP_ERROR_TYPE.serviceUnavailable,
        reason: result.code,
        headers: { [HTTP_HEADER.retryAfter]: String(result.retryAfterSeconds) },
      });
    case START_RUN_RESULT_KIND.rateLimited:
      return createHttpErrorResponse({
        type: HTTP_ERROR_TYPE.rateLimited,
        reason: result.code,
        ...(result.retryAfterSeconds === undefined
          ? {}
          : { headers: { [HTTP_HEADER.retryAfter]: String(result.retryAfterSeconds) } }),
      });
    case START_RUN_RESULT_KIND.planRejected:
      return mapStartRunPlanRejected(result);
  }
}

function mapStartRunPlanRejected(
  result: Extract<StartRunResult, { kind: typeof START_RUN_RESULT_KIND.planRejected }>
): HttpResponseModel {
  if (result.cause === 'integrity') {
    return createHttpErrorResponse({
      type: HTTP_ERROR_TYPE.unprocessable,
      reason: HTTP_ERROR_REASON.planRejected,
    });
  }
  const details = compactHttpErrorDetails({
    message: result.reason,
    ...(result.cause === undefined ? {} : { cause: result.cause }),
    ...(result.supportedVersions === undefined
      ? {}
      : { supportedVersions: result.supportedVersions }),
  });
  return createHttpErrorResponse({
    type: HTTP_ERROR_TYPE.unprocessable,
    reason: mapPlanRejectionReason(result.code),
    ...withOptionalHttpErrorDetails(details),
  });
}

export function mapStartRunEngineError(error: StartRunEngineError): HttpResponseModel {
  switch (error.kind) {
    case START_RUN_ENGINE_ERROR_KIND.intentExpired:
      return createHttpErrorResponse({
        type: HTTP_ERROR_TYPE.conflict,
        reason: HTTP_ERROR_REASON.startRunIntentExpired,
      });
    case START_RUN_ENGINE_ERROR_KIND.adapterNotRegistered:
      return createHttpErrorResponse({
        type: HTTP_ERROR_TYPE.unprocessable,
        reason: HTTP_ERROR_REASON.adapterNotConfigured,
        details: { adapter: error.adapter },
      });
    case START_RUN_ENGINE_ERROR_KIND.commandInvalid: {
      const commandInvalidDetails = compactHttpErrorDetails({
        message: error.reason,
        cause: normalizeHttpErrorReason(error.code),
      });
      return createHttpErrorResponse({
        type: HTTP_ERROR_TYPE.unprocessable,
        reason: HTTP_ERROR_REASON.planRejected,
        ...withOptionalHttpErrorDetails(commandInvalidDetails),
      });
    }
    case START_RUN_ENGINE_ERROR_KIND.unsupportedPlanVersion: {
      const unsupportedPlanDetails = compactHttpErrorDetails({
        message: `Unsupported plan version: ${error.planVersion}`,
        supportedVersions: error.supportedVersions,
      });
      return createHttpErrorResponse({
        type: HTTP_ERROR_TYPE.unprocessable,
        reason: HTTP_ERROR_REASON.unsupportedPlanVersion,
        ...withOptionalHttpErrorDetails(unsupportedPlanDetails),
      });
    }
  }
}

export function mapAuthenticationFailure(code: AuthenticationFailureCode): HttpResponseModel {
  return createHttpErrorResponse({
    type: HTTP_ERROR_TYPE.unauthorized,
    reason: code,
  });
}

export function mapAuthorizationFailure(reason: DeniedReason): HttpResponseModel {
  return createHttpErrorResponse({
    type: HTTP_ERROR_TYPE.forbidden,
    reason,
  });
}

function mapPlanRejectionReason(code: string): string {
  return code === START_RUN_PLAN_REJECTION_CODE.rejected
    ? HTTP_ERROR_REASON.planRejected
    : normalizeHttpErrorReason(code);
}
