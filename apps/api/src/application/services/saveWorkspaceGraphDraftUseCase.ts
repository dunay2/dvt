/**
 * Owned concern: save protected workspace graph authoring drafts with
 * capability, compare-and-swap, idempotency, audit, and format metadata.
 *
 * The use case persists editable authoring truth only. It does not compile the
 * draft, invent compatibility payloads, or translate HTTP responses.
 */
import { randomUUID } from 'node:crypto';

import {
  WorkspaceGraphAuthoringDraftSchema,
  WORKSPACE_GRAPH_DRAFT_AUDIT_ACTION,
  WORKSPACE_GRAPH_DRAFT_AUDIT_OUTCOME,
  WORKSPACE_GRAPH_DRAFT_CAPABILITY_MODE,
  parseWorkspaceGraphDraftSaveResponse,
  resolveWorkspaceGraphDraftCanvasIds,
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
  WORKSPACE_GRAPH_DRAFT_INITIAL_REVISION,
  type WorkspaceGraphDraftAuditOutcome,
  type WorkspaceGraphDraftAuditRef,
  type WorkspaceGraphDraftSaveRequest,
  type WorkspaceGraphDraftSaveResponse,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import type { IWorksheetCanvasModelQuery } from '../ports/worksheetCanvasModel.js';
import { WorkspaceFileRevisionConflictError } from '../ports/workspaceFiles.js';
import type {
  IWorkspaceFileBatchMutationPort,
  IWorkspaceFileRepository,
  WorkspaceFileBatchReceipt,
} from '../ports/workspaceFiles.js';
import type {
  IWorkspaceGraphDraftAuditPort,
  IWorkspaceGraphDraftStore,
  WorkspaceGraphDraftDecisionContext,
  WorkspaceGraphDraftSaveStoreResult,
} from '../ports/workspaceGraphDraft.js';

import { verifyWorksheetOrigin, WorksheetOriginConflict } from './verifyWorksheetOrigin.js';
import {
  applyWarehouseSourceRemovalFilePlan,
  buildWarehouseSourceRemovalFilePlan,
  rollbackWarehouseSourceRemovalFilePlan,
  type WarehouseSourceRemovalFilePlan,
} from './warehouseSourceRemovalPlan.js';

export type SaveWorkspaceGraphDraftUseCaseResult = {
  readonly kind: 'response';
  readonly httpStatus: 200 | 401 | 403 | 409 | 422;
  readonly response: WorkspaceGraphDraftSaveResponse;
};

type SaveInput = {
  readonly request: WorkspaceGraphDraftSaveRequest;
  readonly worksheetQuery?: IWorksheetCanvasModelQuery | undefined;
  readonly decision: WorkspaceGraphDraftDecisionContext;
};
type SaveOutcome = SaveWorkspaceGraphDraftUseCaseResult;

export class SaveWorkspaceGraphDraftUseCase {
  public constructor(
    private readonly store: IWorkspaceGraphDraftStore,
    private readonly audit: IWorkspaceGraphDraftAuditPort,
    private readonly clock: () => Date,
    private readonly sourceRemoval: Readonly<{
      workspaceFiles: Pick<IWorkspaceFileRepository, 'getFileContent'>;
      batchMutation: IWorkspaceFileBatchMutationPort;
    }>
  ) {}

  public async execute(input: SaveInput): Promise<SaveOutcome> {
    const { decision, request } = input;
    if (decision.capability.mode !== WORKSPACE_GRAPH_DRAFT_CAPABILITY_MODE.writable)
      return this.denied(decision);
    if (request.schemaVersion !== WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION)
      return this.unsupported(input);
    const { saveResult, workspaceFileConflictPath } = await this.persist(input);
    if (saveResult.kind === 'conflict')
      return this.conflict(input, saveResult, workspaceFileConflictPath);
    if (saveResult.kind !== 'saved') return this.rejected(input, saveResult);
    return this.saved(input, saveResult);
  }

  private async denied(decision: WorkspaceGraphDraftDecisionContext): Promise<SaveOutcome> {
    const outcome =
      decision.capability.mode === WORKSPACE_GRAPH_DRAFT_CAPABILITY_MODE.readOnly
        ? WORKSPACE_GRAPH_DRAFT_AUDIT_OUTCOME.readOnly
        : WORKSPACE_GRAPH_DRAFT_AUDIT_OUTCOME.forbidden;
    const denied = parseWorkspaceGraphDraftSaveResponse({
      kind: 'denied',
      capability: decision.capability,
      auditRef: buildAuditRef(decision, outcome),
    });
    await this.audit.record({
      action: WORKSPACE_GRAPH_DRAFT_AUDIT_ACTION.draftWrite,
      outcome: denied.auditRef.outcome,
      decision,
    });
    return {
      kind: 'response',
      httpStatus: decision.authentication === 'unauthenticated' ? 401 : 403,
      response: denied,
    };
  }

  private async unsupported({ request, decision }: SaveInput): Promise<SaveOutcome> {
    const unsupported = parseWorkspaceGraphDraftSaveResponse({
      kind: 'unsupported_schema_version',
      capability: decision.capability,
      auditRef: buildAuditRef(decision, WORKSPACE_GRAPH_DRAFT_AUDIT_OUTCOME.allowed),
      expectedSchemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
      requestedSchemaVersion: request.schemaVersion,
    });
    await this.audit.record({
      action: WORKSPACE_GRAPH_DRAFT_AUDIT_ACTION.draftWrite,
      outcome: WORKSPACE_GRAPH_DRAFT_AUDIT_OUTCOME.allowed,
      decision,
      metadata: {
        rejectionReason: 'unsupported_schema_version',
        requestedSchemaVersion: request.schemaVersion,
        expectedSchemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
      },
    });
    return { kind: 'response', httpStatus: 422, response: unsupported };
  }

  private async persist(input: SaveInput) {
    const { request } = input;
    const previousRecord = await this.store.read(request.scope);
    const sourceRemovalPlan = await this.buildSourceRemovalPlan(request, previousRecord);
    let appliedSourceRemoval: WorkspaceFileBatchReceipt | null = null;
    let saveResult: WorkspaceGraphDraftSaveStoreResult;
    try {
      const worksheetOrigin = await verifyWorksheetOrigin(input, previousRecord?.revision);
      appliedSourceRemoval = await this.applySourceRemoval(request, sourceRemovalPlan);
      saveResult = await this.store.save({
        ...this.storeRequest(input),
        ...(worksheetOrigin ? { worksheetOrigin } : {}),
      });
    } catch (error) {
      if (!appliedSourceRemoval && isSaveConflict(error))
        return draftConflict(previousRecord, request, error);
      await this.rollbackSourceRemovalAfterFailure({
        request,
        plan: sourceRemovalPlan,
        appliedReceipt: appliedSourceRemoval,
        cause: error,
      });
      throw error;
    }

    if (saveResult.kind !== 'saved') {
      await this.rollbackSourceRemovalAfterFailure({
        request,
        plan: sourceRemovalPlan,
        appliedReceipt: appliedSourceRemoval,
        cause: new Error(`Workspace graph draft save returned ${saveResult.kind}.`),
      });
    }
    return { saveResult, workspaceFileConflictPath: null };
  }

  private async applySourceRemoval(
    request: WorkspaceGraphDraftSaveRequest,
    plan: WarehouseSourceRemovalFilePlan | null
  ) {
    if (!plan) return null;
    return applyWarehouseSourceRemovalFilePlan({
      scope: request.scope,
      idempotencyKey: request.idempotencyKey,
      plan,
      batchMutation: this.sourceRemoval.batchMutation,
    });
  }

  private storeRequest({ request, decision }: SaveInput) {
    return {
      scope: request.scope,
      schemaVersion: request.schemaVersion,
      expectedRevision: request.expectedRevision,
      idempotencyKey: request.idempotencyKey,
      draft: request.draft,
      canvasIds: resolveWorkspaceGraphDraftCanvasIds(request.draft),
      requestHash: createSaveRequestHash(request, decision.principal?.principalId),
      revision: randomUUID(),
      nowIso: this.clock().toISOString(),
    };
  }

  private async rejected(
    { decision, request }: SaveInput,
    saveResult: Extract<
      WorkspaceGraphDraftSaveStoreResult,
      { kind: 'authoring_authority_conflict' | 'idempotency_mismatch' }
    >
  ): Promise<SaveOutcome> {
    const kind = saveResult.kind;
    const details =
      kind === 'authoring_authority_conflict' ? { canvasIds: saveResult.canvasIds } : {};
    const response = parseWorkspaceGraphDraftSaveResponse({
      kind,
      capability: decision.capability,
      auditRef: buildAuditRef(decision, WORKSPACE_GRAPH_DRAFT_AUDIT_OUTCOME.conflict),
      ...details,
    });
    const metadata =
      kind === 'authoring_authority_conflict'
        ? details
        : { idempotencyKey: request.idempotencyKey };
    await this.audit.record({
      action: WORKSPACE_GRAPH_DRAFT_AUDIT_ACTION.draftWrite,
      outcome: response.auditRef.outcome,
      decision,
      metadata: { rejectionReason: kind, ...metadata },
    });
    return { kind: 'response', httpStatus: 409, response };
  }

  private async conflict(
    { decision, request }: SaveInput,
    saveResult: Extract<WorkspaceGraphDraftSaveStoreResult, { kind: 'conflict' }>,
    workspaceFileConflictPath: string | null
  ): Promise<SaveOutcome> {
    const conflict = {
      kind: 'conflict',
      capability: decision.capability,
      auditRef: buildAuditRef(decision, WORKSPACE_GRAPH_DRAFT_AUDIT_OUTCOME.conflict),
      formatMeta: {
        schemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
        storedSchemaVersion: saveResult.storedSchemaVersion,
      },
      currentRevision: saveResult.currentRevision,
    } as const;
    const response = parseWorkspaceGraphDraftSaveResponse(conflict);
    await this.audit.record({
      action: WORKSPACE_GRAPH_DRAFT_AUDIT_ACTION.draftWrite,
      outcome: response.auditRef.outcome,
      decision,
      metadata: {
        expectedRevision: request.expectedRevision,
        currentRevision: conflict.currentRevision,
        ...(workspaceFileConflictPath === null ? {} : { workspaceFileConflictPath }),
      },
    });
    return {
      kind: 'response',
      httpStatus: 409,
      response,
    };
  }

  private async saved(
    { decision, request }: SaveInput,
    saveResult: Extract<WorkspaceGraphDraftSaveStoreResult, { kind: 'saved' }>
  ): Promise<SaveOutcome> {
    const saved = {
      kind: 'saved',
      capability: decision.capability,
      auditRef: buildAuditRef(decision, WORKSPACE_GRAPH_DRAFT_AUDIT_OUTCOME.allowed),
      formatMeta: {
        schemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
        storedSchemaVersion: saveResult.schemaVersion,
      },
      revision: saveResult.revision,
    } as const;
    const response = parseWorkspaceGraphDraftSaveResponse(saved);
    await this.audit.record({
      action: WORKSPACE_GRAPH_DRAFT_AUDIT_ACTION.draftWrite,
      outcome: response.auditRef.outcome,
      decision,
      metadata: {
        revision: saved.revision,
        expectedRevision: request.expectedRevision,
        idempotencyKey: request.idempotencyKey,
        deduplicated: saveResult.deduplicated,
        initialRevision:
          request.expectedRevision === WORKSPACE_GRAPH_DRAFT_INITIAL_REVISION ? true : undefined,
      },
    });
    return {
      kind: 'response',
      httpStatus: 200,
      response,
    };
  }

  private async buildSourceRemovalPlan(
    request: WorkspaceGraphDraftSaveRequest,
    previousRecord: Awaited<ReturnType<IWorkspaceGraphDraftStore['read']>>
  ): Promise<WarehouseSourceRemovalFilePlan | null> {
    if (previousRecord?.revision !== request.expectedRevision) return null;
    if (previousRecord.schemaVersion !== WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION) return null;
    const previousDraft = WorkspaceGraphAuthoringDraftSchema.safeParse(previousRecord.draftPayload);
    if (!previousDraft.success) return null;

    const plan = await buildWarehouseSourceRemovalFilePlan({
      scope: request.scope,
      previousDraft: previousDraft.data,
      nextDraft: request.draft,
      workspaceFiles: this.sourceRemoval.workspaceFiles,
    });
    return plan.writes.length === 0 && plan.deletes.length === 0 ? null : plan;
  }

  private async rollbackSourceRemovalAfterFailure(input: {
    readonly request: WorkspaceGraphDraftSaveRequest;
    readonly plan: WarehouseSourceRemovalFilePlan | null;
    readonly appliedReceipt: WorkspaceFileBatchReceipt | null;
    readonly cause: unknown;
  }): Promise<void> {
    if (!input.plan || !input.appliedReceipt) return;
    if (input.appliedReceipt.deduplicated) return;
    try {
      await rollbackWarehouseSourceRemovalFilePlan({
        scope: input.request.scope,
        idempotencyKey: input.request.idempotencyKey,
        plan: input.plan,
        appliedReceipt: input.appliedReceipt,
        batchMutation: this.sourceRemoval.batchMutation,
      });
    } catch (rollbackError) {
      throw new AggregateError(
        [input.cause, rollbackError],
        'Workspace graph draft save failed and source YAML rollback was incomplete.',
        { cause: rollbackError }
      );
    }
  }
}

function createSaveRequestHash(
  request: WorkspaceGraphDraftSaveRequest,
  principalId?: string
): string {
  return sha256HexUtf8(
    jcsCanonicalize({
      ...(request.worksheet ? { worksheet: request.worksheet, principalId } : {}),
      scope: request.scope,
      schemaVersion: request.schemaVersion,
      expectedRevision: request.expectedRevision,
      draft: request.draft,
    })
  );
}

function buildAuditRef(
  decision: WorkspaceGraphDraftDecisionContext,
  outcome: WorkspaceGraphDraftAuditOutcome
): WorkspaceGraphDraftAuditRef {
  return {
    correlationId: decision.correlationId,
    decisionId: decision.decisionId,
    action: WORKSPACE_GRAPH_DRAFT_AUDIT_ACTION.draftWrite,
    outcome,
    recordedAt: decision.recordedAt,
  };
}

function isSaveConflict(error: unknown) {
  return (
    error instanceof WorksheetOriginConflict || error instanceof WorkspaceFileRevisionConflictError
  );
}
function draftConflict(
  previous: Awaited<ReturnType<IWorkspaceGraphDraftStore['read']>>,
  request: WorkspaceGraphDraftSaveRequest,
  error: unknown
) {
  return {
    workspaceFileConflictPath:
      error instanceof WorkspaceFileRevisionConflictError ? error.path : null,
    saveResult: {
      kind: 'conflict' as const,
      currentRevision: previous?.revision ?? request.expectedRevision,
      storedSchemaVersion: previous?.schemaVersion ?? WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
      updatedAt: previous?.updatedAt ?? null,
    },
  };
}
