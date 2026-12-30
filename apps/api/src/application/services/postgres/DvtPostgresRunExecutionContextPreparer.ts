/**
 * Owned concern: bind admitted DVT Run workloads to one governed PostgreSQL connection.
 * @baseline ADR-0064: Substrait semantic reference and bounded logical profile
 * @decision Resolve the authorized connection reference before dispatch without persisting credentials.
 * @consequence DVT Run reaches Temporal with one exact non-secret PostgreSQL execution context.
 * @version 1.0.0
 */
import {
  DVT_REJECTIONS,
  DVT_POSTGRES_PLUGIN_CONTEXT_KEY,
  DvtOperationalRunWorkloadV1Schema,
  WorkspaceGraphAuthoringDraftSchema,
  type DvtOperationalRunWorkloadV1,
  KNOWN_STEP_KINDS,
  resolveDvtPostgresPublication,
  type DvtPostgresRelationTargetV1,
  type DvtOperationalRejection,
  type ExecutionPlan,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import type {
  IRunExecutionContextPreparer,
  PreparedRunPluginContext,
  RunExecutionContextPreparation,
} from '../../ports/runExecutionContextPreparer.js';
import {
  WarehouseConnectionNotFoundError,
  type IWarehouseConnectionCatalog,
} from '../../ports/warehouseSourceImport.js';
import {
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
  type IWorkspaceGraphDraftStore,
} from '../../ports/workspaceGraphDraft.js';

type DraftReader = Pick<IWorkspaceGraphDraftStore, 'read'>;

function matchesSelection(
  { selection, scope }: RunExecutionContextPreparation,
  workload: DvtOperationalRunWorkloadV1
): boolean {
  const outputId = resolveDvtPostgresPublication(workload).nodeId;
  return (
    selection.mode === 'explicit' &&
    selection.nodeIds.length === 1 &&
    selection.nodeIds[0] === outputId &&
    jcsCanonicalize(scope) === jcsCanonicalize(workload.scope)
  );
}

async function currentPreview(
  reader: DraftReader,
  input: RunExecutionContextPreparation,
  workload: DvtOperationalRunWorkloadV1
): Promise<boolean> {
  if (!matchesSelection(input, workload)) return false;
  const stored = await reader.read(input.scope).catch(() => null);
  if (stored?.schemaVersion !== WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION) return false;
  if (
    stored.revision !== workload.graph.draftRevision ||
    jcsCanonicalize(stored.scope) !== jcsCanonicalize(input.scope)
  )
    return false;
  const draft = WorkspaceGraphAuthoringDraftSchema.safeParse(stored.draftPayload);
  return (
    draft.success && (draft.data.activeCanvasId ?? draft.data.canvas.id) === workload.graph.canvasId
  );
}

function postgresCredential(
  connection: Awaited<ReturnType<IWarehouseConnectionCatalog['getConnection']>>,
  expectedId: string
): string | undefined {
  if (connection.id !== expectedId || connection.type !== 'postgres') return undefined;
  return connection.credentialRef;
}

function publicationToken(
  input: RunExecutionContextPreparation,
  workload: DvtOperationalRunWorkloadV1,
  target: DvtPostgresRelationTargetV1
): string {
  const workloadSha256 = sha256HexUtf8(jcsCanonicalize(workload));
  return sha256HexUtf8(
    jcsCanonicalize({
      schemaVersion: 'dvt-postgres-publication-token.v1',
      plan: {
        planId: input.planRef.planId,
        planVersion: input.planRef.planVersion,
        sha256: input.planRef.sha256,
      },
      workloadSha256,
      runId: input.runId,
      target,
    })
  );
}

export class DvtPostgresRunExecutionContextPreparer implements IRunExecutionContextPreparer {
  public readonly contextKey = DVT_POSTGRES_PLUGIN_CONTEXT_KEY;

  public constructor(
    private readonly deps: {
      readonly catalog: IWarehouseConnectionCatalog;
      readonly workspaceGraphDraftStore: DraftReader;
      readonly predecessorReader?: DvtPostgresPublicationPredecessorReader;
    }
  ) {}

  public isRequired(plan: ExecutionPlan): boolean {
    return plan.steps.some(
      (step) => step.kind === KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD
    );
  }

  public async prepare(input: RunExecutionContextPreparation): Promise<PreparedRunPluginContext> {
    const steps = input.plan.steps.filter(
      (step) => step.kind === KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD
    );
    if (steps.length !== 1) {
      return { ok: false, ...DVT_REJECTIONS.runWorkloadCountInvalid };
    }

    const parsed = DvtOperationalRunWorkloadV1Schema.safeParse(steps[0]!.stepTypeConfig);
    if (!parsed.success) {
      return { ok: false, ...DVT_REJECTIONS.runIntentRequired };
    }
    const workload = parsed.data;
    if (!(await currentPreview(this.deps.workspaceGraphDraftStore, input, workload))) {
      return { ok: false, ...DVT_REJECTIONS.projectionStale };
    }
    return this.preparePublication(input, workload);
  }

  private async preparePublication(
    input: RunExecutionContextPreparation,
    workload: DvtOperationalRunWorkloadV1
  ): Promise<PreparedRunPluginContext> {
    const publication = resolveDvtPostgresPublication(workload);
    const { connectionRef } = workload;

    try {
      const connection = await this.deps.catalog.getConnection(
        input.scope,
        connectionRef.connectionId
      );
      const credentialRef = postgresCredential(connection, connectionRef.connectionId);
      if (credentialRef === undefined) {
        return { ok: false, ...DVT_REJECTIONS.runConnectionUnavailable };
      }
      if (this.deps.predecessorReader === undefined) {
        return {
          ok: false,
          ...DVT_REJECTIONS.runPublicationUnavailable,
        };
      }
      const predecessor = await this.deps.predecessorReader.observe({
        credentialRef,
        target: publication.target,
        schemaDigestSha256: workload.targetProjection.schemaDigestSha256,
      });
      if (!predecessor.ok) {
        return { ok: false, ...PREDECESSOR_REJECTIONS[predecessor.reason] };
      }
      return {
        ok: true,
        context: {
          connectionRef,
          credentialRef,
          publicationToken: publicationToken(input, workload, publication.target),
          expectedPredecessorToken: predecessor.predecessorToken ?? 'absent',
        },
      };
    } catch (error) {
      if (error instanceof WarehouseConnectionNotFoundError) {
        return { ok: false, ...DVT_REJECTIONS.runConnectionNotFound };
      }
      throw error;
    }
  }
}

export interface DvtPostgresPublicationPredecessorReader {
  observe(input: {
    readonly credentialRef: string;
    readonly target: DvtPostgresRelationTargetV1;
    readonly schemaDigestSha256: string;
  }): Promise<
    | { readonly ok: true; readonly predecessorToken: string | null }
    | {
        readonly ok: false;
        readonly reason: 'credential_unavailable' | 'unmanaged_target' | 'schema_mismatch';
      }
  >;
}

const PREDECESSOR_REJECTIONS = {
  credential_unavailable: DVT_REJECTIONS.runConnectionUnavailable,
  unmanaged_target: DVT_REJECTIONS.runTargetUnmanaged,
  schema_mismatch: DVT_REJECTIONS.runSchemaMismatch,
} as const satisfies Record<
  Extract<
    Awaited<ReturnType<DvtPostgresPublicationPredecessorReader['observe']>>,
    { ok: false }
  >['reason'],
  DvtOperationalRejection
>;
