/** Persist and reopen the same current Model through the existing graph draft store. */
import { WorkspaceGraphAuthoringDraftSchema } from '@dvt/contracts';

import type { PostgresWorkspaceGraphDraftStore } from '../../../src/infrastructure/workspaceGraphDraft/PostgresWorkspaceGraphDraftStore.js';
import {
  sqlAuth,
  type ModelSqlHarness,
} from '../../application/services/canvasModelSql.fixtures.js';
import { buildWorkspaceGraphDraftSaveRequest } from '../../fixtures/workspaceGraphDraftFixture.js';
import {
  buildSemanticSaveUseCase,
  writableSemanticDecision,
} from '../workspaceGraphDraftSemanticPersistence.support.js';

export async function saveModelSqlDraft(
  store: PostgresWorkspaceGraphDraftStore,
  h: Pick<ModelSqlHarness, 'draft' | 'record'>,
  revision: string
): Promise<string> {
  const { scope } = h.record;
  const decision = writableSemanticDecision();
  const { response } = await buildSemanticSaveUseCase(store).execute({
    decision: {
      ...decision,
      scope,
      requestedScope: {
        tenantId: sqlAuth.scope.tenantId,
        projectId: sqlAuth.scope.projectId!,
        environmentId: sqlAuth.scope.environmentId!,
      },
      principal: sqlAuth.principal,
      capability: { ...decision.capability, scope },
    },
    request: buildWorkspaceGraphDraftSaveRequest({
      draft: h.draft,
      scope,
      expectedRevision: revision,
      idempotencyKey: `save-${revision}`,
    }),
  });
  if (response.kind !== 'saved') throw new Error(JSON.stringify(response));
  return response.revision;
}

export function readModelSqlDraft(
  store: PostgresWorkspaceGraphDraftStore,
  h: ModelSqlHarness
): void {
  h.store.read.mockImplementation(async () => {
    const record = await store.read(h.record.scope);
    if (!record) throw new Error('Expected the persisted Model draft.');
    return {
      ...record,
      draftPayload: WorkspaceGraphAuthoringDraftSchema.parse(record.draftPayload),
    };
  });
}
