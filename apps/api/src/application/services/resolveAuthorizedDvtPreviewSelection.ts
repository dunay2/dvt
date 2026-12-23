/**
 * Owned concern: bind protected Flow selections to their authorized server-side projections.
 */
import type {
  DvtProtectedWorkspaceGraphProvenance,
  ExecutionSelection,
  GenericGraphSourceV1,
} from '@dvt/contracts';
import {
  DVT_POSTGRES_MAX_PUBLICATIONS,
  DVT_REJECTIONS,
  type DvtOperationalRejection,
} from '@dvt/contracts';
import { resolvePostgresWorkspaceNodeInstances } from '@dvt/postgres-projection';

import type { AuthorizedCommandExecutionContext } from '../ports/authContract.js';
import type { IDbtModelProducerResolver } from '../ports/dbtModelProducer.js';

import type { DvtOperationalWorkloadProjector } from './dvtOperationalWorkloadProjector.js';
import type {
  DvtPostgresTargetProjectionPublisher,
  DvtPostgresTargetProjectionPublishInput,
} from './dvtPostgresTargetProjectionPublisher.js';
import { projectPostgresPublications } from './postgres/postgresPlanPublications.js';
import type {
  ExecutableSubgraphSelectionRejection,
  ResolveAuthorizedExecutableSubgraphService,
} from './resolveAuthorizedExecutableSubgraph.js';

export type AuthorizedDvtPreviewSelectionResolution =
  | {
      readonly ok: true;
      readonly value: {
        readonly graphSource: GenericGraphSourceV1;
        readonly nodeIds: readonly string[];
        readonly decisionScopeNodeIds: readonly string[];
        readonly requestedRootNodeIds: readonly string[];
      };
    }
  | {
      readonly ok: false;
      readonly rejection: ExecutableSubgraphSelectionRejection;
    };

type ProjectionPhase = 'model-producers' | 'target-projection';

export class ResolveAuthorizedDvtPreviewSelectionService {
  public constructor(
    private readonly deps: {
      readonly graphDraftResolver: Pick<
        ResolveAuthorizedExecutableSubgraphService,
        'executeWithAuthorizedDraft' | 'deriveRoot'
      >;
      readonly targetProjectionPublisher: Pick<DvtPostgresTargetProjectionPublisher, 'publish'>;
      readonly workloadProjector: Pick<DvtOperationalWorkloadProjector, 'project'>;
      readonly onProjectionFailure?: (event: { requestId: string; phase: ProjectionPhase }) => void;
      readonly modelProducers?: IDbtModelProducerResolver;
    }
  ) {}

  private async prepareProjection(
    input: DvtPostgresTargetProjectionPublishInput,
    context: AuthorizedCommandExecutionContext
  ) {
    let phase: ProjectionPhase = 'model-producers';
    try {
      const externalProducers = await this.deps.modelProducers?.resolve(
        resolvePostgresWorkspaceNodeInstances(input.draft.nodes).filter((node) =>
          input.selectedNodeIds.includes(node.id)
        ),
        context
      );
      phase = 'target-projection';
      const selection = externalProducers == null ? input : { ...input, externalProducers };
      const publication = await this.deps.targetProjectionPublisher.publish(selection);
      if (!publication.ok) return publication;
      return { ok: true as const, selection, targetProjection: publication.value };
    } catch {
      this.deps.onProjectionFailure?.({ requestId: context.requestId, phase });
      return { ok: false as const, ...DVT_REJECTIONS.previewTargetProjectionFailed };
    }
  }

  public async execute(
    input: {
      readonly selection: ExecutionSelection;
      readonly provenance: DvtProtectedWorkspaceGraphProvenance;
    },
    context: AuthorizedCommandExecutionContext
  ): Promise<AuthorizedDvtPreviewSelectionResolution> {
    const scope = previewScope(context);
    if (!scope) {
      return reject(DVT_REJECTIONS.previewScopeIncomplete);
    }

    if (input.selection.nodeIds.length > DVT_POSTGRES_MAX_PUBLICATIONS)
      return reject(DVT_REJECTIONS.runWorkloadCountInvalid);
    const resolved = await this.deps.graphDraftResolver.executeWithAuthorizedDraft(
      { selection: input.selection },
      context
    );
    if (!resolved.ok) return resolved;

    const { authorizedDraft } = resolved.value;
    const activeCanvasId = authorizedDraft.draft.activeCanvasId ?? authorizedDraft.draft.canvas.id;
    if (activeCanvasId !== input.provenance.canvasId) {
      return reject(DVT_REJECTIONS.previewCanvasMismatch);
    }

    const workload = await projectPostgresPublications(
      resolved.value,
      (root) => this.deps.graphDraftResolver.deriveRoot(authorizedDraft.draft, root),
      async (branch) => {
        const prepared = await this.prepareProjection(
          {
            scope,
            draft: authorizedDraft.draft,
            selectedNodeIds: branch.nodeIds,
            selectedEdgeIds: branch.edgeIds,
          },
          context
        );
        if (!prepared.ok) return prepared;
        return this.deps.workloadProjector.project({
          ...prepared.selection,
          draftRevision: authorizedDraft.revision,
          canvasId: input.provenance.canvasId,
          targetProjection: prepared.targetProjection,
        });
      }
    );
    if (!workload.ok) {
      const { ok: _ok, ...rejection } = workload;
      return reject(rejection);
    }

    const workloadNodeIds = workload.graphSource.nodes.map((node) => node.nodeId);
    return {
      ok: true,
      value: {
        graphSource: workload.graphSource,
        nodeIds: workloadNodeIds,
        decisionScopeNodeIds: workloadNodeIds,
        requestedRootNodeIds: workloadNodeIds,
      },
    };
  }
}

function previewScope({ scope }: AuthorizedCommandExecutionContext) {
  const projectId = scope.projectId?.value;
  const environmentId = scope.environmentId?.value;
  if (projectId === undefined || environmentId === undefined) return;
  return { tenantId: scope.tenantId.value, projectId, environmentId };
}

function reject(
  rejection: DvtOperationalRejection
): Extract<AuthorizedDvtPreviewSelectionResolution, { readonly ok: false }> {
  return {
    ok: false,
    rejection,
  };
}
