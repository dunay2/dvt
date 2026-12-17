/**
 * Owned concern: orchestrate one verified physical warehouse Source rebind and
 * compensate the dbt artifact if graph CAS loses the race.
 */
import {
  WorkspaceGraphAuthoringDraftSchema,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';

import {
  WarehouseSourceRebindBindingConflictError,
  WarehouseSourceRebindIdempotencyMismatchError,
  WarehouseSourceRebindNodeNotFoundError,
  type RebindWarehouseSourceInput,
  type RebindWarehouseSourceOutput,
} from '../ports/warehouseSourceRebind.js';
import type {
  IWorkspaceFileBatchMutationPort,
  IWorkspaceFileRepository,
} from '../ports/workspaceFiles.js';
import type { IWorkspaceGraphDraftStore } from '../ports/workspaceGraphDraft.js';
import {
  resolveWorkspaceGraphDraftCanvasIds,
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
} from '../ports/workspaceGraphDraft.js';

import type { WarehouseConnectionSourceObjectReader } from './WarehouseConnectionSourceObjectReader.js';
import {
  type SourceYamlRebindPlan,
  applySourceYamlRebindPlan,
  rollbackSourceYamlRebindPlan,
} from './warehouseSourceRebindArtifactTransaction.js';
import { prepareWarehouseSourceRebind } from './warehouseSourceRebindPlan.js';
import { resolveSourceRebindRevision } from './warehouseSourceRebindRevision.js';

export class RebindWarehouseSourceUseCase {
  public constructor(
    private readonly deps: Readonly<{
      draftStore: IWorkspaceGraphDraftStore;
      sourceObjectReader: WarehouseConnectionSourceObjectReader;
      workspaceFiles: Pick<IWorkspaceFileRepository, 'getFileContent'>;
      batchMutation: IWorkspaceFileBatchMutationPort;
      now: () => Date;
    }>
  ) {}

  public async execute(input: RebindWarehouseSourceInput): Promise<RebindWarehouseSourceOutput> {
    const stored = await this.deps.draftStore.read(input.scope);
    if (stored == null) throw new WarehouseSourceRebindNodeNotFoundError(input.nodeId);

    const draft = parseDraft(stored.draftPayload);
    const intent = resolveSourceRebindRevision(input, stored.revision, draft);
    if (intent.receipt) return intent.receipt;
    const prepared = await prepareWarehouseSourceRebind({
      command: input,
      draft: draft,
      sourceObjectReader: this.deps.sourceObjectReader,
      workspaceFiles: this.deps.workspaceFiles,
    });
    const appliedFile = await this.updateArtifact(input, prepared.yamlPlan);
    try {
      const saveResult = await this.deps.draftStore.save({
        scope: input.scope,
        schemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
        expectedRevision: stored.revision,
        idempotencyKey: input.idempotencyKey,
        draft: prepared.nextDraft,
        canvasIds: resolveWorkspaceGraphDraftCanvasIds(prepared.nextDraft),
        requestHash: intent.requestHash,
        revision: intent.revision,
        nowIso: this.deps.now().toISOString(),
      });
      assertSaved(saveResult, input.idempotencyKey);
      return {
        schemaVersion: 'source-rebind-result.v1',
        nodeId: input.nodeId,
        draftRevision: saveResult.revision,
        connectedSourceRef: prepared.nextRef,
      };
    } catch (error) {
      if (appliedFile != null && !appliedFile.deduplicated) {
        await rollbackSourceYamlRebindPlan({
          scope: input.scope,
          idempotencyKey: input.idempotencyKey,
          plan: prepared.yamlPlan,
          appliedReceipt: appliedFile,
          batchMutation: this.deps.batchMutation,
        });
      }
      throw error;
    }
  }
  private async updateArtifact(
    input: RebindWarehouseSourceInput,
    plan: SourceYamlRebindPlan
  ): Promise<Awaited<ReturnType<typeof applySourceYamlRebindPlan>> | null> {
    return plan.previousFile.content === plan.content
      ? null
      : await applySourceYamlRebindPlan({
          scope: input.scope,
          idempotencyKey: input.idempotencyKey,
          plan,
          batchMutation: this.deps.batchMutation,
        });
  }
}

function parseDraft(payload: unknown): WorkspaceGraphAuthoringDraft {
  const parsedDraft = WorkspaceGraphAuthoringDraftSchema.safeParse(payload);
  if (!parsedDraft.success) {
    throw new WarehouseSourceRebindBindingConflictError('The persisted graph draft is invalid.');
  }
  return parsedDraft.data;
}

type SaveResult = Awaited<ReturnType<IWorkspaceGraphDraftStore['save']>>;
function assertSaved(
  saveResult: SaveResult,
  key: string
): asserts saveResult is Extract<SaveResult, { kind: 'saved' }> {
  if (saveResult.kind === 'idempotency_mismatch') {
    throw new WarehouseSourceRebindIdempotencyMismatchError(key);
  }
  if (saveResult.kind !== 'saved') throw new WarehouseSourceRebindBindingConflictError();
}
