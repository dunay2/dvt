/** Bind original text to the exact authorized proposal before the one graph write. */
import type { WorkspaceGraphDraftSaveRequest } from '@dvt/contracts';

import { buildWorkspaceGraphDraftAccessScope } from '../ports/accessDecisionScopes.js';
import {
  CanvasModelSqlAccessDeniedError,
  CanvasModelSqlUnavailableError,
} from '../ports/canvasModelSql.js';
import type { IWorksheetCanvasModelQuery } from '../ports/worksheetCanvasModel.js';
import {
  WORKSPACE_GRAPH_DRAFT_ACTION,
  type VerifiedWorksheetOrigin,
  type WorkspaceGraphDraftDecisionContext,
} from '../ports/workspaceGraphDraft.js';

import { matchesConfirmedProposal } from './worksheetProposalIdentity.js';

export class WorksheetOriginConflict extends Error {}

export async function verifyWorksheetOrigin(
  {
    request,
    decision,
    worksheetQuery,
  }: {
    request: WorkspaceGraphDraftSaveRequest;
    decision: WorkspaceGraphDraftDecisionContext;
    worksheetQuery?: IWorksheetCanvasModelQuery | undefined;
  },
  currentRevision?: string
): Promise<VerifiedWorksheetOrigin | undefined> {
  const { worksheet } = request;
  if (!worksheet) return;
  if (!worksheetQuery) throw new WorksheetOriginConflict();
  if (worksheet.expectedRevision !== request.expectedRevision) throw new WorksheetOriginConflict();
  // Only the store can return an earlier receipt or a CAS conflict on a stale retry.
  if (currentRevision && currentRevision !== request.expectedRevision) return;
  const context = worksheetContext(decision);
  const proposal = await worksheetQuery.execute(worksheet, context).catch(rejectInvalidOrigin);
  if (proposal.status !== 'valid') throw new WorksheetOriginConflict();
  if (!matchesConfirmedProposal(proposal, request)) throw new WorksheetOriginConflict();
  return {
    principalId: context.principal.principalId,
    canvasId: proposal.canvasId,
    transformNodeId: proposal.modelId,
    sql: worksheet.sql,
    sqlSha256: proposal.sqlSha256,
  };
}

function rejectInvalidOrigin(error: unknown): never {
  if (
    error instanceof CanvasModelSqlUnavailableError ||
    error instanceof CanvasModelSqlAccessDeniedError
  )
    throw new WorksheetOriginConflict();
  throw error;
}

function worksheetContext(decision: WorkspaceGraphDraftDecisionContext) {
  if (!decision.principal) throw new WorksheetOriginConflict();
  const { tenantId, projectId, environmentId } = decision.requestedScope;
  return {
    principal: decision.principal,
    scope: buildWorkspaceGraphDraftAccessScope(tenantId, projectId, environmentId),
    action: WORKSPACE_GRAPH_DRAFT_ACTION.save,
    requestId: decision.requestId,
    authorizedAt: new Date(decision.recordedAt),
  };
}
