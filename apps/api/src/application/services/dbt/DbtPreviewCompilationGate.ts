/**
 * Owned concern: require native SQL compilation before file-model plan admission.
 * @baseline PreviewPlan binds materialization to an accepted source revision.
 * @decision Compile the authorized resource set with the server-owned target.
 * @consequence Parse results, missing SQL and stale compilations cannot enable Run.
 * @version 1.0.0
 */
import type {
  DbtModelPreviewSql,
  DbtModelSqlSelection,
  DbtProjectGraphProjection,
  DbtStepSelector,
} from '@dvt/contracts';

import type {
  DbtProjectAnalysis,
  DbtProjectAnalysisDependency,
  DbtProjectAnalysisResource,
  IDbtProjectAnalyzerPort,
} from '../../ports/dbtProjectAnalysis.js';
import type { WorkspaceStorageScope } from '../../ports/workspaceFiles.js';

import { compiledDbtStepSelectors } from './dbtCompiledStepSelectors.js';
import { matchesFreshnessTarget } from './dbtFreshnessTarget.js';
import { dbtModelPreviewSql } from './dbtModelPreviewSql.js';
import { confirmedModels, matchesUnitTest } from './dbtUnitTestTargets.js';

type CompilationResource = Pick<
  DbtProjectGraphProjection['nodes'][number],
  | 'uniqueId'
  | 'resourceType'
  | 'originalFilePath'
  | 'materialized'
  | 'testMetadata'
  | 'sourceLocation'
  | 'identifier'
  | 'sourceName'
  | 'freshnessEnabled'
>;

type CompilationInput = Readonly<{
  scope: WorkspaceStorageScope;
  projectRoot: string;
  contentSetSha256: string;
  dbtVersion: string;
  adapter: string;
  targetName: string;
  resources: readonly CompilationResource[];
  inspectDbtModel?: DbtModelSqlSelection;
  unitTargets?: readonly CompilationResource[];
}> &
  (
    | { dbtVariablesJson: string; expectedDependencies: readonly DbtProjectAnalysisDependency[] }
    | { dbtVariablesJson?: never; expectedDependencies?: never }
  );

type CompilationResult =
  | Readonly<{
      ok: true;
      dbtModelSql?: DbtModelPreviewSql;
      selectors: ReadonlyMap<string, DbtStepSelector>;
    }>
  | Readonly<{ ok: false; reason: string }>;

function matchesCompiledResource(
  resource: CompilationInput['resources'][number],
  result: DbtProjectAnalysisResource | undefined,
  models: ReadonlySet<string>
): boolean {
  if (!result || result.resourceType !== resource.resourceType) return false;
  if (result.resourceType === 'source') return matchesFreshnessTarget(resource, result);
  if (result.resourceType === 'unit_test') return matchesUnitTest(resource, result, models);
  if (result.resourceType !== 'seed') return Boolean(result.compiledSql?.trim());
  return (
    result.originalFilePath === resource.originalFilePath &&
    result.originalFilePath?.endsWith('.csv') === true
  );
}

export class DbtPreviewCompilationGate {
  public constructor(private readonly analyzer: IDbtProjectAnalyzerPort) {}

  public async execute(input: CompilationInput): Promise<CompilationResult> {
    const paths = [...input.resources, ...(input.unitTargets ?? [])].map(
      (resource) => resource.originalFilePath
    );
    if (paths.length === 0 || paths.some((path) => !path?.trim())) {
      return { ok: false, reason: 'The selected dbt resources have no compilable file identity.' };
    }
    try {
      const analysis = await this.analyzer.analyze({
        scope: input.scope,
        projectRoot: input.projectRoot,
        ...(input.inspectDbtModel ? { expectedContentSetSha256: input.contentSetSha256 } : {}),
        operation: {
          kind: 'compile',
          selectors: [...new Set(paths.map((path) => `path:${path}`))].sort(),
          targetName: input.targetName,
          ...(input.dbtVariablesJson === undefined
            ? {}
            : { dbtVariablesJson: input.dbtVariablesJson }),
        },
      });
      return admitCompilation(input, analysis);
    } catch {
      return {
        ok: false,
        reason: 'Native dbt compilation is unavailable. Compile successfully before executing.',
      };
    }
  }
}

function sameRevision(input: CompilationInput, analysis: DbtProjectAnalysis): boolean {
  const { projectRevision } = analysis;
  if (analysis.status !== 'valid' || analysis.adapterType !== input.adapter) return false;
  return (
    projectRevision.projectRoot === input.projectRoot &&
    projectRevision.contentSetSha256 === input.contentSetSha256 &&
    projectRevision.dbtVersion === input.dbtVersion
  );
}

function missingResourceReason(type: CompilationResource['resourceType']): string {
  if (type === 'source')
    return 'Native dbt compilation did not confirm the selected source and freshness policy.';
  if (type === 'unit_test') return 'Native dbt compilation did not confirm the model under test.';
  if (type === 'seed') return 'Native dbt compilation did not confirm the selected CSV identity.';
  return 'Native dbt compilation produced no SQL for a selected resource.';
}

function checkResources(
  input: CompilationInput,
  analysis: DbtProjectAnalysis,
  selected: ReadonlySet<string>
): string | undefined {
  const compiled = new Map(analysis.resources.map((resource) => [resource.uniqueId, resource]));
  const targets = confirmedModels(input.unitTargets ?? [], compiled);
  const missing = input.resources.find(
    (resource) => !matchesCompiledResource(resource, compiled.get(resource.uniqueId), targets)
  );
  if (missing) return missingResourceReason(missing.resourceType);
  return variableChange(input, analysis, selected, compiled);
}

function variableChange(
  input: CompilationInput,
  analysis: DbtProjectAnalysis,
  selected: ReadonlySet<string>,
  compiled: ReadonlyMap<string, DbtProjectAnalysisResource>
): string | undefined {
  if (input.dbtVariablesJson === undefined) return;
  const changed = input.resources.some((resource) => {
    const result = compiled.get(resource.uniqueId)!;
    return (
      result.originalFilePath !== resource.originalFilePath ||
      result.materialized !== resource.materialized
    );
  });
  if (
    changed ||
    !sameSelectedDependencies(selected, analysis.dependencies, input.expectedDependencies)
  ) {
    return 'The compiled dbt variables changed the selected model structure or dependencies. Review the model before running.';
  }
}

function admitCompilation(
  input: CompilationInput,
  analysis: DbtProjectAnalysis
): CompilationResult {
  if (!sameRevision(input, analysis))
    return {
      ok: false,
      reason: 'Native dbt compilation did not accept the current project revision and target.',
    };
  const selected = new Set(input.resources.map(({ uniqueId }) => uniqueId));
  const reason = checkResources(input, analysis, selected);
  if (reason) return { ok: false, reason };
  const selectors = compiledDbtStepSelectors(analysis.resources, selected);
  if (!selectors)
    return { ok: false, reason: 'A compiled dbt resource has no unambiguous execution selector.' };
  if (!input.inspectDbtModel) return { ok: true, selectors };
  const dbtModelSql = dbtModelPreviewSql(input.inspectDbtModel, input.resources, analysis);
  return dbtModelSql
    ? { ok: true, selectors, dbtModelSql }
    : { ok: false, reason: 'Native dbt compilation could not confirm the requested model file.' };
}

function sameSelectedDependencies(
  selected: ReadonlySet<string>,
  actual: readonly DbtProjectAnalysisDependency[],
  expected: readonly DbtProjectAnalysisDependency[]
): boolean {
  const incoming = (edges: readonly DbtProjectAnalysisDependency[]): string[] =>
    edges
      .filter((edge) => selected.has(edge.targetUniqueId))
      .map(({ sourceUniqueId, targetUniqueId, relation }) =>
        JSON.stringify([sourceUniqueId, targetUniqueId, relation])
      );
  const authorized = new Set(incoming(expected));
  const compiled = new Set(incoming(actual));
  return compiled.size === authorized.size && [...compiled].every((edge) => authorized.has(edge));
}
