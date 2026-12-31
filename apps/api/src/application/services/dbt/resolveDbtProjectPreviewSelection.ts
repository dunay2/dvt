/**
 * Owned concern: admit a file selection only after native compile and a second authority read.
 * @decision Read authority, compile natively, then read authority again before admission.
 * @consequence Asynchronous source or destination changes cannot persist a runnable file plan.
 */
import {
  findDbtPythonBlocker,
  postgresDbtPythonBlockers,
  projectDbtFileExecutionGraph,
} from '@dvt/contracts';
import type {
  DbtModelPreviewSql,
  DbtModelSqlSelection,
  DbtProjectFilesProvenance,
  DbtProjectGraphProjection,
  ExecutionSelection,
  GenericGraphSourceV1,
  RunParameterOverride,
} from '@dvt/contracts';

import type { AuthorizedCommandExecutionContext } from '../../ports/authContract.js';
import type { WorkspaceStorageScope } from '../../ports/workspaceFiles.js';
import type { ProjectDbtGraphFromFilesUseCase } from '../projectDbtGraphFromFilesUseCase.js';

import { bindCompiledDbtStepSelectors } from './dbtCompiledStepSelectors.js';
import type { DbtPreviewCompilationGate } from './DbtPreviewCompilationGate.js';
import {
  buildAuthoritativeGraph,
  findProvenanceMismatch,
  reject,
  sameGraphSource,
  sameStringSet,
} from './dbtPreviewSelectionPolicy.js';
import { bindDbtInvocationGraph, resolveDbtCompileVariables } from './dbtRunParameterBinding.js';
import { unitTestTargets } from './dbtUnitTestTargets.js';

type DbtPreviewSelectionDependencies = Readonly<{
  projectGraph: Pick<ProjectDbtGraphFromFilesUseCase, 'execute'>;
  dbtCompilation: Pick<DbtPreviewCompilationGate, 'execute'>;
}>;

type DbtPreviewSelectionInput = Readonly<{
  selection: ExecutionSelection;
  graphSource: GenericGraphSourceV1;
  inspectDbtModel?: DbtModelSqlSelection;
  parameterOverrides?: readonly RunParameterOverride[];
}>;

type DbtPreviewSelectionResolution =
  | Readonly<{
      ok: true;
      value: {
        readonly graphSource: GenericGraphSourceV1;
        readonly nodeIds: readonly string[];
        readonly requestedRootNodeIds: readonly string[];
        readonly decisionScopeNodeIds: readonly string[];
        readonly dbtModelSql?: DbtModelPreviewSql;
        readonly dbtVariablesJson?: string;
      };
    }>
  | ReturnType<typeof reject>;

async function readCurrentProjection(
  owner: DbtPreviewSelectionDependencies['projectGraph'],
  scope: WorkspaceStorageScope,
  provenance: DbtProjectFilesProvenance
) {
  try {
    const value = await owner.execute({
      canvasId: provenance.canvasId,
      scope,
      ...(provenance.operation?.command === 'source freshness'
        ? { includeGovernedSourceIdentity: true }
        : {}),
    });
    const mismatch = findProvenanceMismatch(value, provenance);
    if (mismatch !== null) return reject('dbt_project_preview_provenance_stale', mismatch);
    return { ok: true as const, value };
  } catch {
    return reject(
      'dbt_project_preview_projection_unavailable',
      'The authoritative dbt project projection could not be resolved.'
    );
  }
}

function selectedParameters(
  input: DbtPreviewSelectionInput,
  projection: DbtProjectGraphProjection,
  provenance: DbtProjectFilesProvenance,
  environmentId: string
) {
  const selectedIds = new Set(provenance.selectedUniqueIds);
  const resources = projection.nodes.filter((node) => selectedIds.has(node.uniqueId));
  const invalid = resources.find((node) => node.runParameterError === 'invalid_declaration');
  if (invalid) {
    return reject(
      'dbt_project_parameters_invalid',
      `Check config.meta.dvt.run_parameters for ${invalid.uniqueId} in ${invalid.originalFilePath ?? provenance.projectRoot}.`
    );
  }
  let dbtVariablesJson: string | undefined;
  try {
    dbtVariablesJson = resolveDbtCompileVariables(
      resources,
      input.parameterOverrides ?? [],
      environmentId
    );
  } catch {
    return reject(
      'dbt_project_parameters_invalid',
      'The supplied values do not match the selected model parameter declarations.'
    );
  }

  return { ok: true as const, resources, dbtVariablesJson };
}

function previewRequest(
  input: DbtPreviewSelectionInput,
  provenance: DbtProjectFilesProvenance,
  context: AuthorizedCommandExecutionContext
) {
  const projectId = context.scope.projectId?.value;
  const environmentId = context.scope.environmentId?.value;
  if (projectId === undefined || environmentId === undefined) {
    return reject(
      'authorized_scope_incomplete',
      'Authorized scope is missing projectId or environmentId.'
    );
  }
  if (input.selection.mode !== 'explicit') {
    return reject(
      'dbt_project_selection_mode_unsupported',
      'File-authoritative dbt Preview requires an explicit resolved selection.'
    );
  }
  if (!sameStringSet(input.selection.nodeIds, provenance.selectedUniqueIds)) {
    return reject(
      'dbt_project_selection_provenance_mismatch',
      'Execution selection must match the resource set bound into dbt Preview provenance.'
    );
  }

  const scope = { tenantId: context.scope.tenantId.value, projectId, environmentId };
  return { ok: true as const, scope };
}

function authorizedGraph(
  projection: DbtProjectGraphProjection,
  submitted: GenericGraphSourceV1,
  provenance: DbtProjectFilesProvenance
) {
  const selected = provenance.selectedUniqueIds;
  const graph = projectDbtFileExecutionGraph(projection, provenance.operation);
  if (
    provenance.operation &&
    !sameStringSet(
      selected,
      graph.nodes.map((node) => node.nodeId)
    )
  ) {
    return reject(
      'dbt_project_selection_provenance_mismatch',
      'The command requires exactly the selected resource and its authorized dependencies.'
    );
  }
  const canonicalGraph = buildAuthoritativeGraph(graph, selected);
  if (!canonicalGraph.ok) {
    return canonicalGraph;
  }
  if (!sameGraphSource(submitted, canonicalGraph.value)) {
    return reject(
      'dbt_project_graph_source_mismatch',
      'Browser graph semantics do not match the current authoritative dbt project projection.'
    );
  }

  return {
    ok: true as const,
    selection: canonicalGraph.value,
    scopeIds: graph.nodes.map((node) => node.nodeId),
  };
}

async function prepareSelection(
  input: DbtPreviewSelectionInput,
  provenance: DbtProjectFilesProvenance,
  context: AuthorizedCommandExecutionContext,
  deps: DbtPreviewSelectionDependencies
) {
  const request = previewRequest(input, provenance, context);
  if (!request.ok) return request;
  const { scope } = request;
  const authority = await readCurrentProjection(deps.projectGraph, scope, provenance);
  if (!authority.ok) return authority;
  const projection = authority.value;
  const authorized = authorizedGraph(projection, input.graphSource, provenance);
  if (!authorized.ok) return authorized;
  const python = findDbtPythonBlocker(
    postgresDbtPythonBlockers(projection),
    provenance.selectedUniqueIds
  );
  if (python !== undefined) {
    return reject(
      'dbt_project_selected_resource_not_executable',
      `PostgreSQL cannot run the Python model ${python}. Select an independent SQL branch or convert the model to SQL.`
    );
  }
  const parameters = selectedParameters(input, projection, provenance, scope.environmentId);
  if (!parameters.ok) return parameters;
  return { ok: true as const, projection, scope, authorized, parameters };
}

export async function resolveDbtProjectPreviewSelection(
  input: DbtPreviewSelectionInput,
  provenance: DbtProjectFilesProvenance,
  context: AuthorizedCommandExecutionContext,
  deps: DbtPreviewSelectionDependencies
): Promise<DbtPreviewSelectionResolution> {
  const prepared = await prepareSelection(input, provenance, context, deps);
  if (!prepared.ok) return prepared;
  const { projection, scope, authorized, parameters } = prepared;
  const { resources, dbtVariablesJson } = parameters;
  const compilation = await deps.dbtCompilation.execute({
    scope,
    projectRoot: provenance.projectRoot,
    contentSetSha256: provenance.contentSetSha256,
    dbtVersion: provenance.dbtVersion,
    adapter: provenance.executionTarget.adapter,
    targetName: provenance.executionTarget.targetName,
    resources,
    ...(input.inspectDbtModel && { inspectDbtModel: input.inspectDbtModel }),
    ...unitTestTargets(resources, projection.nodes),
    ...(dbtVariablesJson === undefined
      ? {}
      : { dbtVariablesJson, expectedDependencies: projection.edges }),
  });
  if (!compilation.ok) {
    return reject('dbt_project_compilation_required', compilation.reason);
  }
  // Compilation is asynchronous: re-use the authority owner to reject edits or
  // destination changes that occurred while dbt was working, before persisting a plan.
  const confirmed = await readCurrentProjection(deps.projectGraph, scope, provenance);
  if (!confirmed.ok) return confirmed;

  const admittedGraph = bindCompiledDbtStepSelectors(authorized.selection, compilation.selectors);
  return {
    ok: true,
    value: {
      graphSource: bindDbtInvocationGraph(admittedGraph, scope, provenance, dbtVariablesJson),
      ...(compilation.dbtModelSql && { dbtModelSql: compilation.dbtModelSql }),
      ...(dbtVariablesJson === undefined ? {} : { dbtVariablesJson }),
      nodeIds: [...provenance.selectedUniqueIds],
      requestedRootNodeIds: [...input.selection.nodeIds],
      decisionScopeNodeIds: authorized.scopeIds,
    },
  };
}
