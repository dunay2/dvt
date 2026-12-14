/** Bind original text to the exact authorized proposal before the one graph write. */
import type { WorksheetCanvasModelProposal, WorkspaceGraphDraftSaveRequest } from '@dvt/contracts';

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

interface Confirmation {
  request: WorkspaceGraphDraftSaveRequest;
  decision: WorkspaceGraphDraftDecisionContext;
  worksheetQuery?: IWorksheetCanvasModelQuery | undefined;
}
export async function verifyWorksheetOrigin(
  { request, decision, worksheetQuery }: Confirmation,
  currentRevision: string | undefined
): Promise<VerifiedWorksheetOrigin | undefined> {
  const { worksheet } = request;
  if (!worksheet) return;
  if (!worksheetQuery) throw new WorksheetOriginConflict();
  const expected = confirmedRevision(
    worksheet.expectedRevision,
    request.expectedRevision,
    currentRevision
  );
  // Only the store can return an earlier receipt or a CAS conflict on a stale retry.
  if (currentRevision !== expected) return;
  const context = worksheetContext(decision);
  const proposal = await worksheetQuery.execute(worksheet, context).catch(rejectInvalidOrigin);
  return verifiedOrigin(proposal, request, context.principal.principalId);
}
function verifiedOrigin(
  proposal: WorksheetCanvasModelProposal,
  request: WorkspaceGraphDraftSaveRequest,
  principalId: string
) {
  const worksheet = request.worksheet;
  if (!worksheet || proposal.status !== 'valid') throw new WorksheetOriginConflict();
  if (!matchesConfirmedProposal(proposal, request)) throw new WorksheetOriginConflict();
  return {
    principalId,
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

function confirmedRevision(
  worksheetRevision: string,
  expected: string,
  current: string | undefined
) {
  if (!current || worksheetRevision !== expected) throw new WorksheetOriginConflict();
  return expected;
}
