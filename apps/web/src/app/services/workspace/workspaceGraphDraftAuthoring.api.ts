/** Owned concern: adapt the workspace graph draft authoring port to the protected HTTP API. */
import {
  parseWorkspaceGraphDraftReadResponse,
  parseWorkspaceGraphDraftSaveResponse,
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
  WORKSPACE_GRAPH_DRAFT_CAPABILITY_REASON,
  WORKSPACE_GRAPH_DRAFT_INITIAL_REVISION,
} from '@dvt/contracts';

import type {
  IWorkspaceGraphDraftAuthoringPort,
  SaveWorkspaceGraphDraftAuthoringInput,
  WorkspaceGraphDraftAuthoringReadResult,
  WorkspaceGraphDraftAuthoringSaveResult,
} from '../../ports/workspaceGraphDraftAuthoring';
import { unreadableApiResponse, type ApiClient } from '../api/createApiClient';
import {
  buildWorkspaceGraphDraftEndpoint,
  createRequestFailedApiError,
  parseJsonResponse,
  readWorkspaceGraphDraftScope,
  WORKSPACE_GRAPH_DRAFT_ENDPOINT,
} from './workspaceGraphDraftHttp';

type DraftResponse =
  WorkspaceGraphDraftAuthoringReadResult | WorkspaceGraphDraftAuthoringSaveResult;

const statusByOutcome = {
  ok: 200,
  saved: 200,
  not_found: 404,
  conflict: 409,
  idempotency_mismatch: 409,
  authoring_authority_conflict: 409,
  format_error: 422,
  unsupported_schema_version: 422,
} satisfies Record<Exclude<DraftResponse['kind'], 'denied'>, number>;

function draftResponseStatus(result: DraftResponse): number {
  if (result.kind !== 'denied') return statusByOutcome[result.kind];
  return result.capability.reason === WORKSPACE_GRAPH_DRAFT_CAPABILITY_REASON.unauthenticated
    ? 401
    : 403;
}

/** A draft conflict or denial has a typed body. Never acknowledge a mismatched status. */
async function readDraftResponse<T extends DraftResponse>(
  endpoint: string,
  response: Response,
  parse: (payload: unknown) => T
): Promise<T> {
  const payload = await parseJsonResponse(response);
  let result: T;
  try {
    result = parse(payload);
  } catch {
    throw invalidDraftResponse(endpoint, response, payload);
  }
  if (draftResponseStatus(result) !== response.status)
    throw invalidDraftResponse(endpoint, response, payload);
  return result;
}

function invalidDraftResponse(endpoint: string, response: Response, payload: unknown): Error {
  return response.ok
    ? unreadableApiResponse(endpoint, response.status)
    : createRequestFailedApiError(endpoint, response.status, payload);
}

function buildWorkspaceGraphDraftSaveRequestBody(input: SaveWorkspaceGraphDraftAuthoringInput) {
  return {
    scope: readWorkspaceGraphDraftScope(),
    schemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
    expectedRevision: input.expectedRevision ?? WORKSPACE_GRAPH_DRAFT_INITIAL_REVISION,
    idempotencyKey: input.idempotencyKey,
    ...(input.worksheet ? { worksheet: input.worksheet } : {}),
    draft: input.draft,
  };
}

export function createApiWorkspaceGraphDraftAuthoringPort(
  apiClient: ApiClient
): IWorkspaceGraphDraftAuthoringPort {
  return {
    async readGraphDraft(): Promise<WorkspaceGraphDraftAuthoringReadResult> {
      const endpoint = buildWorkspaceGraphDraftEndpoint(readWorkspaceGraphDraftScope());
      const response = await apiClient.requestRaw(endpoint, {
        method: 'GET',
      });
      return readDraftResponse(endpoint, response, parseWorkspaceGraphDraftReadResponse);
    },

    async saveGraphDraft(
      input: SaveWorkspaceGraphDraftAuthoringInput
    ): Promise<WorkspaceGraphDraftAuthoringSaveResult> {
      const response = await apiClient.requestRaw(WORKSPACE_GRAPH_DRAFT_ENDPOINT, {
        method: 'PUT',
        jsonBody: buildWorkspaceGraphDraftSaveRequestBody(input),
      });
      return readDraftResponse(
        WORKSPACE_GRAPH_DRAFT_ENDPOINT,
        response,
        parseWorkspaceGraphDraftSaveResponse
      );
    },
  };
}
