/** Adapt protected plan HTTP calls to workbench outcomes. */
import {
  matchesDbtModelSql,
  parsePlanPreviewRejectedOutcome,
  parsePlanPreviewProvenance,
  parsePlanPreviewPersistResponse,
} from '@dvt/contracts';

import type { PlanRef, RunContext } from '../../types/engine';
import type { IPlansPort, PlanPreviewInput } from '../../ports/plans';
import { ApiError, type ApiClient } from '../api/createApiClient';
import { normalizeProtectedRuntimeRejection } from '../api/protectedRuntimeRejection';
import { asRecord, parseContractPlanPayload } from './planApiDecoders';
import { mapContractPlanToUi, mapPreviewPayloadToUi } from './planViewMapper';

type AcceptedPreview = ReturnType<typeof parsePlanPreviewPersistResponse>;

function assertCurrentProject(input: PlanPreviewInput, preview: AcceptedPreview): void {
  // The strict parser gives the request and response the same canonical field order.
  const expected = parsePlanPreviewProvenance(input.provenance);
  if (JSON.stringify(expected) !== JSON.stringify(preview.provenance)) {
    throw new Error('The active dbt project or execution target changed.');
  }
}

function bindModelSql(input: PlanPreviewInput, preview: AcceptedPreview) {
  const selection = input.graphSource && input.inspectDbtModel;
  const sql = preview.dbtModelSql;
  if (!selection) {
    if (sql) throw new Error('Unexpected dbt preview SQL.');
    return {};
  }
  if (!matchesDbtModelSql(selection, sql)) {
    throw new Error('Invalid dbt preview SQL identity.');
  }
  assertCurrentProject(input, preview);
  return { dbtModelSql: sql };
}

export function createApiPlansService(apiClient: ApiClient): IPlansPort {
  return {
    previewPlan: async (input: PlanPreviewInput) => {
      try {
        const payload = await apiClient.postJson<PlanPreviewInput, unknown>(
          '/plans/preview',
          input
        );
        const preview = parsePlanPreviewPersistResponse(payload);
        return {
          kind: 'accepted',
          plan: mapPreviewPayloadToUi(preview),
          ...bindModelSql(input, preview),
        };
      } catch (error) {
        const rejectedOutcome = parseTypedPreviewRejection(error);
        if (rejectedOutcome?.kind === 'selection-rejected') {
          return {
            kind: rejectedOutcome.kind,
            rejection: rejectedOutcome.rejection,
          };
        }
        if (rejectedOutcome?.kind === 'plan-invalid') {
          return {
            kind: rejectedOutcome.kind,
            plan: mapPreviewPayloadToUi(rejectedOutcome),
            validation: rejectedOutcome.validation,
          };
        }
        throw normalizeProtectedRuntimeRejection(error) ?? error;
      }
    },
    importPlan: async (planRef: PlanRef, context: RunContext) => {
      const payload = await apiClient.postJson<{ planRef: PlanRef; context: RunContext }, unknown>(
        '/plans/import',
        {
          planRef,
          context,
        }
      );
      const imported = parseContractPlanPayload(payload);
      return mapContractPlanToUi(imported.contractPlan, imported.planRef, imported.preview);
    },
  };
}

function parseTypedPreviewRejection(
  error: unknown
): ReturnType<typeof parsePlanPreviewRejectedOutcome> | null {
  if (!(error instanceof ApiError) || error.statusCode !== 422) {
    return null;
  }

  const envelope = asRecord(error.responseBody);
  const errorBody = asRecord(envelope?.error);
  if (errorBody?.type !== 'unprocessable') return null;
  if (errorBody.reason !== 'plan_rejected') return null;
  try {
    return parsePlanPreviewRejectedOutcome(errorBody.details);
  } catch {
    return null;
  }
}
