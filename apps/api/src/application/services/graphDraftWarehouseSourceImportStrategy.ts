/**
 * Owned concern: register warehouse source definitions through the graph-draft import authority.
 * @baseline GH-3610: registration and visible Canvas placement are separate actions.
 * @decision Preserve nodeIds and positions; append only semantic source definitions.
 * @consequence Import and retry cannot create or move a Canvas card.
 * @version 1.0.0
 */
import {
  WorkspaceGraphAuthoringDraftSchema,
  type CanvasAuthoringAuthorityBinding,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import {
  WarehouseSourceImportDraftConflictError,
  WarehouseSourceImportIdempotencyMismatchError,
} from '../ports/warehouseSourceImport.js';
import type {
  IWorkspaceFileBatchMutationPort,
  IWorkspaceFileRepository,
} from '../ports/workspaceFiles.js';
import type { IWorkspaceGraphDraftStore } from '../ports/workspaceGraphDraft.js';
import {
  resolveWorkspaceGraphDraftCanvasIds,
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
} from '../ports/workspaceGraphDraft.js';

import {
  bindImportedSourceDefinitions,
  requireSourceImportCanvas,
  readPersistedSourceIds,
  WarehouseSourceImportCanvasNotFoundError,
} from './warehouseSourceDraftDefinitions.js';
import {
  applyWarehouseSourceImportFilePlan,
  buildWarehouseSourceImportFilePlan,
  rollbackWarehouseSourceImportFilePlan,
  type WarehouseSourceImportCommandContext,
  type WarehouseSourceImportStrategyResult,
} from './warehouseSourceImportPlan.js';

export { WarehouseSourceImportCanvasNotFoundError } from './warehouseSourceDraftDefinitions.js';

export class GraphDraftWarehouseSourceImportStrategy {
  public constructor(
    private readonly deps: Readonly<{
      draftStore: IWorkspaceGraphDraftStore;
      workspaceFiles: IWorkspaceFileRepository;
      batchMutation: IWorkspaceFileBatchMutationPort;
      now: () => Date;
    }>
  ) {}

  public async execute(
    context: WarehouseSourceImportCommandContext,
    authorityBinding: CanvasAuthoringAuthorityBinding
  ): Promise<WarehouseSourceImportStrategyResult> {
    if (authorityBinding.authority.kind !== 'graph-draft') {
      throw new Error('Graph-draft Source Import requires graph-draft authority.');
    }

    const stored = await readImportDraft(this.deps.draftStore, context);
    const definitions = requireSourceImportCanvas(stored.draft, context.canvasId);

    const filePlan = await buildWarehouseSourceImportFilePlan({
      context,
      workspaceFiles: this.deps.workspaceFiles,
      authorityProjectRoot: null,
    });
    const mutation = bindImportedSourceDefinitions({
      draft: stored.draft,
      context,
      bindings: filePlan.bindings,
      definitions,
    });
    const appliedReceipt = await applyWarehouseSourceImportFilePlan({
      context,
      plan: filePlan,
      batchMutation: this.deps.batchMutation,
    });
    try {
      const { revision, importedNodeIds } = await this.saveDraft(
        context,
        stored.revision,
        mutation
      );

      return {
        sourcesCreated: filePlan.updates.length,
        yamlFiles: filePlan.updates.map((update) => update.path),
        outcome: {
          kind: 'graph-draft',
          draftRevision: revision,
          importedNodeIds: [...importedNodeIds],
        },
      };
    } catch (error) {
      if (appliedReceipt.deduplicated) throw error;
      return rollbackImport(error, {
        context,
        plan: filePlan,
        appliedReceipt,
        batchMutation: this.deps.batchMutation,
      });
    }
  }

  private async saveDraft(
    context: WarehouseSourceImportCommandContext,
    expectedRevision: string,
    { draft, selectedNodeIds }: ReturnType<typeof bindImportedSourceDefinitions>
  ) {
    const requestHash = sourceImportRequestHash(context);
    const receipt = await this.deps.draftStore.save({
      scope: context.scope,
      schemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
      expectedRevision,
      idempotencyKey: context.idempotencyKey,
      draft,
      canvasIds: resolveWorkspaceGraphDraftCanvasIds(draft),
      requestHash,
      revision: `source-import-${requestHash}`,
      nowIso: this.deps.now().toISOString(),
    });
    if (receipt.kind === 'idempotency_mismatch')
      throw new WarehouseSourceImportIdempotencyMismatchError(context.idempotencyKey);
    if (receipt.kind !== 'saved') throw new WarehouseSourceImportDraftConflictError();
    const importedNodeIds = receipt.deduplicated
      ? await readPersistedImportedNodeIds(this.deps.draftStore, context)
      : selectedNodeIds;
    return { revision: receipt.revision, importedNodeIds };
  }
}

async function readImportDraft(
  draftStore: IWorkspaceGraphDraftStore,
  context: WarehouseSourceImportCommandContext
) {
  const stored = await draftStore.read(context.scope);
  if (!stored) throw new WarehouseSourceImportCanvasNotFoundError(context.canvasId);
  const parsed = WorkspaceGraphAuthoringDraftSchema.safeParse(stored.draftPayload);
  if (!parsed.success) throw new WarehouseSourceImportDraftConflictError();
  return { draft: parsed.data, revision: stored.revision };
}

async function readPersistedImportedNodeIds(
  draftStore: IWorkspaceGraphDraftStore,
  context: WarehouseSourceImportCommandContext
): Promise<readonly string[]> {
  const stored = await draftStore.read(context.scope);
  const parsed = WorkspaceGraphAuthoringDraftSchema.safeParse(stored?.draftPayload);
  if (!parsed.success) throw new WarehouseSourceImportDraftConflictError();
  return readPersistedSourceIds(parsed.data, context);
}

function sourceImportRequestHash(context: WarehouseSourceImportCommandContext): string {
  return sha256HexUtf8(
    jcsCanonicalize({
      scope: context.scope,
      canvasId: context.canvasId,
      connectionId: context.connection.id,
      sourceObjectIds: context.sourceObjects.map((sourceObject) => sourceObject.objectId).sort(),
      groupingStrategy: context.groupingStrategy,
      includeColumns: context.includeColumns,
      addTests: context.addTests,
      addFreshness: context.addFreshness,
    })
  );
}

async function rollbackImport(
  error: unknown,
  input: Parameters<typeof rollbackWarehouseSourceImportFilePlan>[0]
): Promise<never> {
  try {
    await rollbackWarehouseSourceImportFilePlan(input);
  } catch (rollbackError) {
    throw new AggregateError(
      [error, rollbackError],
      'Warehouse Source Import failed and YAML rollback was incomplete.',
      { cause: rollbackError }
    );
  }
  throw error;
}
