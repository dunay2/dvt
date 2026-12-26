/**
 * Owned concern: admit one DVT PostgreSQL workload into the Temporal plugin runner.
 * @baseline ADR-0064: Substrait semantic reference and bounded logical profile
 * @decision Admit only the Run intent of workload V1 and its server-owned context before provider effects.
 * @consequence Preview intent, unsupported versions and mismatched contexts fail permanently at the activity boundary.
 * @version 1.0.0
 */
import {
  createPermanentStepFailure,
  type StepActivity,
  type StepDefinition,
  type StepExecutionContext,
  type StepResult,
  type TemporalStepPluginProfile,
} from '@dvt/adapter-temporal';
import {
  DVT_POSTGRES_PLUGIN_CONTEXT_KEY,
  dvtPostgresTargetKey,
  type DvtPostgresRunBindingV1,
  DvtOperationalRunWorkloadV1Schema,
  KNOWN_STEP_KINDS,
  parseDvtPostgresPluginContext,
  resolveDvtPostgresRunBinding,
  type DvtOperationalRunWorkloadV1,
  type RunExecutionContext,
} from '@dvt/contracts';

import { DvtPostgresExecutionRejectedError } from './dvtPostgresPluginErrors.js';
import type {
  DvtPostgresStepActivityDeps,
  DvtPostgresPluginExecutionInput,
} from './dvtPostgresPluginTypes.js';

export const DVT_POSTGRES_PLUGIN_ID = 'dvt-postgres' as const;

export class DvtPostgresStepActivity implements StepActivity {
  public constructor(private readonly deps: DvtPostgresStepActivityDeps) {}

  public async execute(step: StepDefinition, context: StepExecutionContext): Promise<StepResult> {
    const config = DvtOperationalRunWorkloadV1Schema.safeParse(step.stepTypeConfig);
    if (!config.success) reject(`DVT_RUN_WORKLOAD_V1_REQUIRED:${step.stepId}`);
    const ref = context.runContext.runExecutionContextRef;
    if (ref === undefined) reject(`RUN_EXECUTION_CONTEXT_REQUIRED:${step.stepId}`);

    const runExecutionContext = await this.deps.runExecutionContextReader.resolve(ref);
    const pluginContext = resolveStepContext(step, config.data, context, runExecutionContext);

    try {
      const result = await this.deps.runner.execute({
        step,
        config: config.data,
        executionIdentity: context.executionIdentity,
        runContext: context.runContext,
        runExecutionContext,
        pluginContext,
      });
      if (result.stepId !== step.stepId) reject(`DVT_PLUGIN_RESULT_INVALID:${step.stepId}`);
      return result;
    } catch (error) {
      if (error instanceof DvtPostgresExecutionRejectedError) {
        reject(`${error.code}:${step.stepId}`);
      }
      throw error;
    }
  }
}

export function createDvtPostgresPluginProfile(
  deps: DvtPostgresStepActivityDeps
): TemporalStepPluginProfile {
  return {
    pluginId: DVT_POSTGRES_PLUGIN_ID,
    stepActivitiesByKind: new Map([
      [KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD, new DvtPostgresStepActivity(deps)],
    ]),
  };
}

function resolveStepContext(
  step: StepDefinition,
  workload: DvtOperationalRunWorkloadV1,
  activity: StepExecutionContext,
  context: RunExecutionContext
): DvtPostgresPluginExecutionInput['pluginContext'] {
  const { stepId } = step;
  const raw = context.pluginContexts[DVT_POSTGRES_PLUGIN_CONTEXT_KEY];
  if (raw === undefined) reject(`DVT_PLUGIN_CONTEXT_REQUIRED:${stepId}`);
  let plugin;
  try {
    plugin = parseDvtPostgresPluginContext(raw);
  } catch {
    reject(`DVT_PLUGIN_CONTEXT_INVALID:${stepId}`);
  }
  assertContextAlignment(workload, activity, context, plugin.connectionRef);
  const binding = resolveDvtPostgresRunBinding(
    {
      runId: activity.runContext.runId,
      planId: context.planId,
      planVersion: context.planVersion,
      planSha256: context.planSha256,
    },
    plugin.publications,
    stepId,
    workload
  );
  if (!binding) reject(`DVT_PUBLICATION_BINDING_INVALID:${stepId}`);
  return {
    sourcePublications: sourcePublications(step, workload, plugin.publications),
    credentialRef: plugin.credentialRef,
    publicationToken: binding.publicationToken,
    expectedPredecessorToken: binding.expectedPredecessorToken,
  };
}

function sourcePublications(
  step: StepDefinition,
  workload: DvtOperationalRunWorkloadV1,
  bindings: readonly DvtPostgresRunBindingV1[]
): DvtPostgresPluginExecutionInput['pluginContext']['sourcePublications'] {
  const sources = new Set(
    workload.targetProjection.sourceSchemas.map(({ schema, table }) =>
      dvtPostgresTargetKey({ schema, relation: table })
    )
  );
  const required = new Set(step.dependsOn);
  const matches = bindings.filter(
    (binding) => binding.stepId !== step.stepId && sources.has(dvtPostgresTargetKey(binding))
  );
  const invalid = required.size !== step.dependsOn.length || required.has(step.stepId);
  if (
    invalid ||
    matches.length !== required.size ||
    matches.some(({ stepId }) => !required.has(stepId))
  ) {
    reject(`DVT_PUBLICATION_DEPENDENCIES_INVALID:${step.stepId}`);
  }
  return matches.map(({ schema, relation, publicationToken }) => ({
    schema,
    relation,
    publicationToken,
  }));
}

function sameScope(
  scope: DvtOperationalRunWorkloadV1['scope'],
  run: StepExecutionContext['runContext']
): boolean {
  return (
    scope.tenantId === run.tenantId &&
    scope.projectId === run.projectId &&
    scope.environmentId === run.environmentId
  );
}

function assertAttempt(activity: StepExecutionContext, context: RunExecutionContext): void {
  const { executionIdentity, runContext } = activity;
  const ref = runContext.runExecutionContextRef;
  if (
    executionIdentity.runId !== runContext.runId ||
    context.targetAdapter !== runContext.targetAdapter
  )
    reject('DVT_EXECUTION_PLAN_MISMATCH');
  if (context.planId !== ref?.planId || context.planVersion !== ref.planVersion)
    reject('DVT_EXECUTION_PLAN_MISMATCH');
  if (
    executionIdentity.tenantId !== runContext.tenantId ||
    executionIdentity.environmentId !== runContext.environmentId
  )
    reject('DVT_EXECUTION_SCOPE_MISMATCH');
}

function assertContextAlignment(
  config: DvtOperationalRunWorkloadV1,
  activity: StepExecutionContext,
  context: RunExecutionContext,
  connectionRef: { readonly connectionId: string; readonly provider: string }
): void {
  assertAttempt(activity, context);
  if (!sameScope(config.scope, activity.runContext) || !sameScope(context, activity.runContext))
    reject('DVT_EXECUTION_SCOPE_MISMATCH');
  if (
    connectionRef.connectionId !== config.connectionRef.connectionId ||
    connectionRef.provider !== config.connectionRef.provider
  )
    reject('DVT_CONNECTION_CONTEXT_MISMATCH');
}

function reject(message: string): never {
  throw createPermanentStepFailure(message);
}
