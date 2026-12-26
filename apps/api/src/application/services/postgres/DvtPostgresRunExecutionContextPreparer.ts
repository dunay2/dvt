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
  createDvtPostgresRunBindings,
  type DvtPostgresPublicationSeed,
  WorkspaceGraphAuthoringDraftSchema,
  type DvtOperationalRunWorkloadV1,
  resolveDvtPostgresPublication,
  type DvtPostgresRelationTargetV1,
  type DvtOperationalRejection,
  type ExecutionPlan,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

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

import {
  includesPublishedInputs,
  matchesPublicationRequirements,
} from './postgresPublicationTopology.js';
import { isPostgresPublication, postgresRunSelection } from './postgresRunSelection.js';

type DraftReader = Pick<IWorkspaceGraphDraftStore, 'read'>;

function matchesSavedDependencies(
  draft: WorkspaceGraphAuthoringDraft,
  workloads: readonly DvtOperationalRunWorkloadV1[]
): boolean {
  return (
    matchesPublicationRequirements(draft, workloads) && includesPublishedInputs(draft, workloads)
  );
}

async function currentPreview(
  reader: DraftReader,
  input: RunExecutionContextPreparation,
  workloads: readonly DvtOperationalRunWorkloadV1[]
): Promise<boolean> {
  const workload = workloads[0]!;
  const stored = await reader.read(input.scope).catch(() => null);
  if (stored?.schemaVersion !== WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION) return false;
  if (
    stored.revision !== workload.graph.draftRevision ||
    jcsCanonicalize(stored.scope) !== jcsCanonicalize(input.scope)
  )
    return false;
  const draft = WorkspaceGraphAuthoringDraftSchema.safeParse(stored.draftPayload);
  return (
    draft.success &&
    (draft.data.activeCanvasId ?? draft.data.canvas.id) === workload.graph.canvasId &&
    matchesSavedDependencies(draft.data, workloads)
  );
}

function postgresCredential(
  connection: Awaited<ReturnType<IWarehouseConnectionCatalog['getConnection']>>,
  expectedId: string
): string | undefined {
  if (connection.id !== expectedId || connection.type !== 'postgres') return undefined;
  return connection.credentialRef;
}

async function observePublications(
  reader: DvtPostgresPublicationPredecessorReader,
  credentialRef: string,
  workloads: readonly DvtOperationalRunWorkloadV1[]
): Promise<
  { ok: true; seeds: DvtPostgresPublicationSeed[] } | ({ ok: false } & DvtOperationalRejection)
> {
  const seeds: DvtPostgresPublicationSeed[] = [];
  for (const workload of workloads) {
    const { target } = resolveDvtPostgresPublication(workload);
    const predecessor = await reader.observe({
      credentialRef,
      target,
      schemaDigestSha256: workload.targetProjection.schemaDigestSha256,
    });
    if (!predecessor.ok) return { ok: false, ...PREDECESSOR_REJECTIONS[predecessor.reason] };
    seeds.push({ workload, expectedPredecessorToken: predecessor.predecessorToken ?? 'absent' });
  }
  return { ok: true, seeds };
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
    return plan.steps.some(isPostgresPublication);
  }

  public async prepare(input: RunExecutionContextPreparation): Promise<PreparedRunPluginContext> {
    const selection = postgresRunSelection(input);
    if (!selection.ok) return selection;
    if (!(await currentPreview(this.deps.workspaceGraphDraftStore, input, selection.workloads))) {
      return { ok: false, ...DVT_REJECTIONS.projectionStale };
    }
    return this.preparePublication(input, selection.workloads);
  }

  private async preparePublication(
    { scope, planRef, runId }: RunExecutionContextPreparation,
    workloads: readonly DvtOperationalRunWorkloadV1[]
  ): Promise<PreparedRunPluginContext> {
    const { connectionRef } = workloads[0]!;

    try {
      const connection = await this.deps.catalog.getConnection(scope, connectionRef.connectionId);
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
      const observations = await observePublications(
        this.deps.predecessorReader,
        credentialRef,
        workloads
      );
      if (!observations.ok) return observations;
      return {
        ok: true,
        context: {
          schemaVersion: 'dvt-postgres-run.v1',
          connectionRef,
          credentialRef,
          publications: createDvtPostgresRunBindings(
            {
              runId,
              planId: planRef.planId,
              planVersion: planRef.planVersion,
              planSha256: planRef.sha256,
            },
            observations.seeds
          ),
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
