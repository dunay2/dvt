/**
 * Owned concern: resolve Preview selection from the single authority named by
 * the request, then return server-verified planner input.
 * @baseline PreviewPlan binds selection to the authorized graph and project revision.
 * @decision Re-resolve the named authority and canonicalize technical IDs without locale.
 * @consequence Reordered equivalent graphs match; different identities still reject.
 * @version 1.0.0
 */
import { isDbtFileOperationStepKind } from '@dvt/contracts';
import type {
  DbtModelPreviewSql,
  DbtModelSqlSelection,
  ExecutionSelection,
  GenericGraphSourceV1,
  PlanPreviewProvenance,
  RunParameterOverride,
} from '@dvt/contracts';

import type { AuthorizedCommandExecutionContext } from '../ports/authContract.js';

import type { DbtPreviewCompilationGate } from './dbt/DbtPreviewCompilationGate.js';
import { reject } from './dbt/dbtPreviewSelectionPolicy.js';
import { resolveDbtProjectPreviewSelection } from './dbt/resolveDbtProjectPreviewSelection.js';
import type { ProjectDbtGraphFromFilesUseCase } from './projectDbtGraphFromFilesUseCase.js';
import type { ResolveAuthorizedDvtPreviewSelectionService } from './resolveAuthorizedDvtPreviewSelection.js';
import type {
  ExecutableSubgraphSelectionRejection,
  ResolveAuthorizedExecutableSubgraphService,
} from './resolveAuthorizedExecutableSubgraph.js';

type PreviewSelectionRejection = {
  readonly ok: false;
  readonly rejection: ExecutableSubgraphSelectionRejection;
};

type PreviewSelectionResolution =
  | {
      readonly ok: true;
      readonly value: {
        readonly graphSource: GenericGraphSourceV1;
        readonly nodeIds: readonly string[];
        readonly decisionScopeNodeIds: readonly string[];
        readonly requestedRootNodeIds: readonly string[];
        readonly dbtModelSql?: DbtModelPreviewSql;
        readonly dbtVariablesJson?: string;
      };
    }
  | PreviewSelectionRejection;

type PreviewSelectionInput = {
  readonly selection: ExecutionSelection;
  readonly graphSource?: GenericGraphSourceV1;
  readonly provenance?: PlanPreviewProvenance;
  readonly inspectDbtModel?: DbtModelSqlSelection;
  readonly parameterOverrides?: readonly RunParameterOverride[];
};

type ExternalPreviewSelectionInput = PreviewSelectionInput & {
  readonly graphSource: GenericGraphSourceV1;
};

function unsupportedFileInputs(
  input: PreviewSelectionInput
): PreviewSelectionRejection | undefined {
  const { provenance } = input;
  if (provenance?.kind !== 'dbt-project-files' && input.parameterOverrides !== undefined) {
    return reject(
      'dbt_project_parameters_invalid',
      'Run parameters require a file-authoritative dbt selection.'
    );
  }
  if (!input.inspectDbtModel) return;
  if (provenance?.kind !== 'dbt-project-files' || provenance.operation) {
    return reject(
      'dbt_project_selection_provenance_mismatch',
      'Inspecting SQL requires a dbt file model.'
    );
  }
}

export class ResolveAuthorizedPreviewSelectionService {
  public constructor(
    private readonly deps: {
      readonly graphDraftResolver: Pick<ResolveAuthorizedExecutableSubgraphService, 'execute'>;
      readonly dvtPreviewSelectionResolver?: Pick<
        ResolveAuthorizedDvtPreviewSelectionService,
        'execute'
      >;
      readonly projectGraph: Pick<ProjectDbtGraphFromFilesUseCase, 'execute'>;
      readonly dbtCompilation: Pick<DbtPreviewCompilationGate, 'execute'>;
    }
  ) {}

  public async execute(
    input: PreviewSelectionInput,
    context: AuthorizedCommandExecutionContext
  ): Promise<PreviewSelectionResolution> {
    const { provenance } = input;
    const unsupported = unsupportedFileInputs(input);
    if (unsupported) return unsupported;
    if (provenance?.kind === 'dvt-protected-workspace-graph') {
      return this.resolveProtectedDvt(input.selection, provenance, context);
    }
    if (input.graphSource === undefined) {
      return reject(
        'preview_graph_source_required',
        'Preview requests outside protected DVT authority require graphSource.'
      );
    }

    const externalInput: ExternalPreviewSelectionInput = {
      ...input,
      graphSource: input.graphSource,
    };
    if (provenance?.kind === 'dbt-project-files') {
      return resolveDbtProjectPreviewSelection(externalInput, provenance, context, this.deps);
    }

    return this.resolveDraft(externalInput, context);
  }

  private async resolveProtectedDvt(
    selection: ExecutionSelection,
    provenance: Extract<PlanPreviewProvenance, { kind: 'dvt-protected-workspace-graph' }>,
    context: AuthorizedCommandExecutionContext
  ): Promise<PreviewSelectionResolution> {
    const resolver = this.deps.dvtPreviewSelectionResolver;
    if (resolver === undefined) {
      return reject(
        'dvt_preview_artifact_store_unavailable',
        'DVT Preview requires a configured content-addressed artifact store.'
      );
    }
    return resolver.execute({ selection, provenance }, context);
  }

  private async resolveDraft(
    externalInput: ExternalPreviewSelectionInput,
    context: AuthorizedCommandExecutionContext
  ): Promise<PreviewSelectionResolution> {
    if (externalInput.graphSource.nodes.some((node) => isDbtFileOperationStepKind(node.stepKind))) {
      return reject(
        'dbt_project_selection_provenance_mismatch',
        'This command requires a current file-backed dbt project.'
      );
    }
    const graphDraftResult = await this.deps.graphDraftResolver.execute(externalInput, context);
    return graphDraftResult.ok
      ? {
          ok: true,
          value: {
            graphSource: externalInput.graphSource,
            nodeIds: graphDraftResult.value.nodeIds,
            decisionScopeNodeIds: graphDraftResult.value.decisionScopeNodeIds,
            requestedRootNodeIds: [...externalInput.selection.nodeIds],
          },
        }
      : graphDraftResult;
  }
}
