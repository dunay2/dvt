/**
 * Owned concern: map preview-plan application results to HTTP responses.
 * @baseline ADR-0044: Diagnostic prose and internal message metadata are not the wire contract.
 * @decision Project selection rejections onto the existing strict V1 envelope.
 * @consequence Internal decision fields cannot prevent Web from rendering a typed rejection.
 * @version 1.0.0
 */
import {
  matchesDbtModelSql,
  PLAN_PREVIEW_REJECTED_OUTCOME_CONTRACT_VERSION,
  PLAN_PREVIEW_REJECTED_OUTCOME_KIND,
  type DbtModelPreviewSql,
  type ExecutionPlan,
  type PlanPreviewProvenance,
  type PlanPreviewRejectedOutcome,
  type PlanPreviewSummary,
  type PlanRef,
  type PreviewProfile,
} from '@dvt/contracts';

import { projectDvtPostgresPlanSummary } from '../../application/services/postgres/projectDvtPostgresPlanSummary.js';
import type { PreviewPlanUseCaseResult } from '../../application/services/PreviewPlanUseCase.js';

import {
  createHttpErrorResponse,
  HTTP_ERROR_TYPE,
  type HttpResponseModel,
} from './httpErrorContract.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import type { ParsedPreviewPlanRequest } from './previewPlanRouteParser.js';

export type PreviewRouteResponse = {
  previewProfile: PreviewProfile;
  plan: ExecutionPlan;
  planRef: PlanRef;
  persisted: {
    planRecordId: string;
    canonicalPlanSha256: string;
  };
  validation: {
    valid: true;
    warnings: string[];
  };
  provenance?: PlanPreviewProvenance;
  planSummary?: PlanPreviewSummary;
  dbtModelSql?: DbtModelPreviewSql;
};

export type PreviewPlanRouteResultResponse =
  | {
      readonly kind: 'accepted';
      readonly payload: PreviewRouteResponse;
      readonly noStore?: boolean;
    }
  | {
      readonly kind: 'rejected';
      readonly response: HttpResponseModel;
    };

export function mapPreviewPlanUseCaseResult(
  result: PreviewPlanUseCaseResult,
  parsedRequest: ParsedPreviewPlanRequest
): PreviewPlanRouteResultResponse {
  if (result.kind !== 'accepted') {
    const outcome = buildRejectedOutcome(result, parsedRequest);
    return {
      kind: 'rejected',
      response: createHttpErrorResponse({
        type: HTTP_ERROR_TYPE.unprocessable,
        reason: HTTP_ERROR_REASON.planRejected,
        details: { ...outcome },
      }),
    };
  }

  const payload = buildPreviewResponse(result, parsedRequest);
  const { contractRequest } = parsedRequest;
  const requested = contractRequest.graphSource && contractRequest.inspectDbtModel;
  if (!requested) return { kind: 'accepted', payload };
  const { dbtModelSql } = result;
  if (!matchesDbtModelSql(requested, dbtModelSql)) {
    throw new Error('Invalid dbt compilation identity.');
  }
  return { kind: 'accepted', payload: { ...payload, dbtModelSql }, noStore: true };
}

function buildRejectedOutcome(
  result: Extract<
    PreviewPlanUseCaseResult,
    { readonly kind: 'selection-rejected' | 'plan-invalid' }
  >,
  parsedRequest: ParsedPreviewPlanRequest
): PlanPreviewRejectedOutcome {
  if (result.kind === 'selection-rejected') {
    const { code, cause, reason } = result.rejection;
    return {
      contractVersion: PLAN_PREVIEW_REJECTED_OUTCOME_CONTRACT_VERSION,
      kind: PLAN_PREVIEW_REJECTED_OUTCOME_KIND.selectionRejected,
      rejection: { code, ...(cause === undefined ? {} : { cause }), reason },
    };
  }

  const { validation: _acceptedValidation, ...preview } = buildPreviewResponse(
    result,
    parsedRequest
  );
  return {
    contractVersion: PLAN_PREVIEW_REJECTED_OUTCOME_CONTRACT_VERSION,
    kind: PLAN_PREVIEW_REJECTED_OUTCOME_KIND.planInvalid,
    ...preview,
    validation: result.validation,
  };
}

export function mapPreviewPlanInternalError(): HttpResponseModel {
  return createHttpErrorResponse({
    type: HTTP_ERROR_TYPE.internalServerError,
    reason: HTTP_ERROR_REASON.internalError,
  });
}

function buildPreviewResponse(
  result: Exclude<PreviewPlanUseCaseResult, { kind: 'selection-rejected' }>,
  request: ParsedPreviewPlanRequest
): PreviewRouteResponse {
  const { plan, planRef, planRecord } = result;
  const { previewProfile, contractRequest } = request;
  const { provenance } = contractRequest;
  const planSummary = result.kind === 'accepted' ? projectDvtPostgresPlanSummary(plan) : undefined;
  return {
    previewProfile,
    plan,
    planRef,
    ...(planSummary === undefined ? {} : { planSummary }),
    persisted: {
      planRecordId: planRecord.planId,
      canonicalPlanSha256: planRecord.canonicalHash,
    },
    validation: {
      valid: true,
      warnings: [],
    },
    ...(provenance === undefined ? {} : { provenance }),
  };
}
