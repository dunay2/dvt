/** Bind the initial read and final revision check to the same authorized Canvas. */
import {
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
  WorkspaceGraphAuthoringDraftSchema,
  type WorksheetCanvasModelRequest,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

import { AUTHORIZATION_ACTION, type AuthorizationAction } from '../ports/accessDecision.js';
import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import {
  CanvasModelSqlAccessDeniedError,
  CanvasModelSqlUnavailableError,
} from '../ports/canvasModelSql.js';
import type { IWorkspaceGraphDraftStore } from '../ports/workspaceGraphDraft.js';

import type { AuthorizeCommandScopeService } from './authorizeCommandScopeService.js';
import type { CanvasAuthoringAuthorityPolicy } from './canvasAuthoringAuthorityPolicy.js';
import { worksheetScope } from './worksheetCanvasModelInputs.js';
export type ProposalAuthority = Readonly<{
  store: Pick<IWorkspaceGraphDraftStore, 'read'>;
  authorizer: Pick<AuthorizeCommandScopeService, 'authorize'>;
  authorityPolicy: Pick<CanvasAuthoringAuthorityPolicy, 'resolveGraphDraftReadAuthority'>;
}>;
export async function authorizeProposal(
  deps: ProposalAuthority,
  context: AuthorizedExecutionContext,
  input: WorksheetCanvasModelRequest
) {
  const scope = worksheetScope(context);
  const actions: AuthorizationAction[] = [
    AUTHORIZATION_ACTION.workspaceGraphDraftSave,
    AUTHORIZATION_ACTION.workspaceSourceImportView,
  ];
  if (input.models.some((model) => model.kind === 'dbt-model'))
    actions.push(AUTHORIZATION_ACTION.workspaceFilesView);
  for (const action of actions) {
    const permission = await deps.authorizer.authorize(
      context.principal,
      { ...context.scope, action },
      context.requestId
    );
    if (
      !permission.ok ||
      jcsCanonicalize(worksheetScope(permission.context)) !== jcsCanonicalize(scope)
    )
      throw new CanvasModelSqlAccessDeniedError();
  }
  return scope;
}

async function readProposalRecord(
  deps: ProposalAuthority,
  input: WorksheetCanvasModelRequest,
  context: AuthorizedExecutionContext
) {
  const scope = worksheetScope(context),
    stored = await deps.store.read(scope);
  if (!stored) throw new CanvasModelSqlUnavailableError('model_unavailable');
  const identity = { schema: stored.schemaVersion, scope: stored.scope };
  if (
    jcsCanonicalize(identity) !==
    jcsCanonicalize({ schema: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION, scope })
  )
    throw new CanvasModelSqlUnavailableError('model_unavailable');
  if (stored.revision !== input.expectedRevision)
    throw new CanvasModelSqlUnavailableError('stale_context');
  return stored;
}

export async function readProposalDraft(
  deps: ProposalAuthority,
  input: WorksheetCanvasModelRequest,
  context: AuthorizedExecutionContext
) {
  const scope = worksheetScope(context),
    stored = await readProposalRecord(deps, input, context);
  const draft = WorkspaceGraphAuthoringDraftSchema.parse(stored.draftPayload);
  if ((draft.activeCanvasId ?? draft.canvas.id) !== input.canvasId)
    throw new CanvasModelSqlUnavailableError('model_unavailable');
  const authority = await deps.authorityPolicy.resolveGraphDraftReadAuthority({
    ...scope,
    canvasId: input.canvasId,
  });
  if (authority.kind !== 'resolved' || authority.binding.authority.kind !== 'graph-draft')
    throw new CanvasModelSqlUnavailableError('model_unavailable');
  return draft;
}

export async function assertProposalRevision(
  deps: ProposalAuthority,
  input: WorksheetCanvasModelRequest,
  scope: ReturnType<typeof worksheetScope>
) {
  const current = await deps.store.read(scope);
  if (!current) throw new CanvasModelSqlUnavailableError('stale_context');
  const actual = {
    revision: current.revision,
    schema: current.schemaVersion,
    scope: current.scope,
  };
  if (
    jcsCanonicalize(actual) !==
    jcsCanonicalize({
      revision: input.expectedRevision,
      schema: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
      scope,
    })
  )
    throw new CanvasModelSqlUnavailableError('stale_context');
}
