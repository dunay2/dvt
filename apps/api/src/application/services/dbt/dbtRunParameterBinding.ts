/**
 * Owned concern: bind the exact dbt invocation admitted by Preview to the stored plan.
 * The planner hashes only opaque digests. Run verifies the artifact against the same scope,
 * revision, selection and destination before reusing the native compiler's arguments.
 */
import {
  DBT_FILE_OPERATION_STEP_KINDS,
  isDbtFileOperationStepKind,
  DbtVariablesJsonSchema,
  mergeRunParameterDefinitions,
  projectDbtRunVariables,
  resolveRunParameters,
  type DbtProjectFilesProvenance,
  type DbtProjectGraphProjection,
  type ExecutionPlan,
  type GenericGraphSourceV1,
  type PlanOwnership,
  type RunParameterOverride,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

function invocationDigests(
  scope: PlanOwnership,
  provenance: DbtProjectFilesProvenance,
  dbtVariablesJson?: string
): { parameterSetSha256: string; dbtInvocationSha256: string } {
  // Absence is distinct from an explicitly empty JSON object of CLI variables.
  const parameterSetSha256 = sha256HexUtf8(dbtVariablesJson ?? 'null');
  return {
    parameterSetSha256,
    dbtInvocationSha256: sha256HexUtf8(jcsCanonicalize({ scope, provenance, parameterSetSha256 })),
  };
}

export function resolveDbtCompileVariables(
  resources: readonly DbtProjectGraphProjection['nodes'][number][],
  overrides: readonly RunParameterOverride[],
  environmentId: string
): string | undefined {
  const definitions = mergeRunParameterDefinitions(
    resources.map((node) => node.runParameters ?? [])
  );
  const resolved = resolveRunParameters(definitions, overrides, environmentId);
  return definitions.length === 0
    ? undefined
    : DbtVariablesJsonSchema.parse(jcsCanonicalize(projectDbtRunVariables(resolved)));
}

export function bindDbtInvocationGraph(
  graph: GenericGraphSourceV1,
  scope: PlanOwnership,
  provenance: DbtProjectFilesProvenance,
  dbtVariablesJson?: string
): GenericGraphSourceV1 {
  const digests = invocationDigests(scope, provenance, dbtVariablesJson);
  return {
    ...graph,
    nodes: graph.nodes.map((node) => ({
      ...node,
      stepTypeConfig: { ...node.stepTypeConfig, ...digests },
    })),
  };
}

export function bindDbtInvocationPlan(
  plan: ExecutionPlan,
  provenance: DbtProjectFilesProvenance,
  dbtVariablesJson?: string
): ExecutionPlan {
  return {
    ...plan,
    observability: {
      ...plan.observability,
      extra: {
        ...plan.observability?.extra,
        planPreviewProvenance: {
          ...provenance,
          ...(dbtVariablesJson === undefined ? {} : { dbtVariablesJson }),
        },
      },
    },
  };
}

function hasInvocationDigests(config: Record<string, unknown> | undefined): boolean {
  return (
    config !== undefined && ('parameterSetSha256' in config || 'dbtInvocationSha256' in config)
  );
}

export function hasSubmittedDbtInvocation(input: {
  graphSource?: GenericGraphSourceV1;
  observability?: ExecutionPlan['observability'];
}): boolean {
  const provenance = input.observability?.extra?.['planPreviewProvenance'];
  return (
    (provenance != null && typeof provenance === 'object' && 'dbtVariablesJson' in provenance) ||
    input.graphSource?.nodes.some((node) => hasInvocationDigests(node.stepTypeConfig)) === true
  );
}

function matchesFileCommand(
  steps: ExecutionPlan['steps'],
  provenance?: DbtProjectFilesProvenance
): boolean {
  if (!provenance?.operation) return !steps.some((step) => isDbtFileOperationStepKind(step.kind));
  const kind = DBT_FILE_OPERATION_STEP_KINDS[provenance.operation.command];
  const ids = new Set(provenance.selectedUniqueIds);
  if (steps.length !== ids.size) return false;
  return steps.every(
    (step) =>
      step.kind === kind && ids.delete(step.stepId) && hasInvocationDigests(step.stepTypeConfig)
  );
}

export function readDbtInvocationVariables(
  plan: ExecutionPlan,
  provenance?: DbtProjectFilesProvenance,
  dbtVariablesJson?: string
): { ok: true; dbtVariablesJson?: string } | { ok: false } {
  if (!matchesFileCommand(plan.steps, provenance)) return { ok: false };
  if (
    dbtVariablesJson === undefined &&
    !plan.steps.some((step) => hasInvocationDigests(step.stepTypeConfig))
  ) {
    return { ok: true };
  }
  if (!matchesDbtInvocation(plan, provenance, dbtVariablesJson)) return { ok: false };
  return dbtVariablesJson === undefined ? { ok: true } : { ok: true, dbtVariablesJson };
}

function matchesDbtInvocation(
  plan: ExecutionPlan,
  provenance?: DbtProjectFilesProvenance,
  dbtVariablesJson?: string
): boolean {
  const scope = plan.metadata.ownership;
  if (!scope || !provenance) return false;
  const { parameterSetSha256, dbtInvocationSha256 } = invocationDigests(
    scope,
    provenance,
    dbtVariablesJson
  );
  return (
    plan.steps.length > 0 &&
    plan.steps.every(
      ({ stepTypeConfig }) =>
        stepTypeConfig?.parameterSetSha256 === parameterSetSha256 &&
        stepTypeConfig.dbtInvocationSha256 === dbtInvocationSha256
    )
  );
}
