/** Project publication scope from the validated workload of an immutable plan. */
import {
  DvtOperationalRunWorkloadV1Schema,
  KNOWN_STEP_KINDS,
  resolveDvtPostgresPublication,
  type ExecutionPlan,
  type PlanPreviewSummary,
} from '@dvt/contracts';

export function projectDvtPostgresPlanSummary(plan: ExecutionPlan): PlanPreviewSummary | undefined {
  const [step, ...otherSteps] = plan.steps;
  if (
    otherSteps.length !== 0 ||
    step?.kind !== KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD
  ) {
    return undefined;
  }
  const workload = DvtOperationalRunWorkloadV1Schema.safeParse(step.stepTypeConfig);
  if (!workload.success) return undefined;

  const { graph, targetProjection } = workload.data;
  const { target } = resolveDvtPostgresPublication(workload.data);
  return {
    executor: 'postgres',
    nodeCount: graph.selectedNodeIds.length,
    stepCount: plan.steps.length,
    sourceTables: targetProjection.sourceSchemas.map(({ schema, table }) => `${schema}.${table}`),
    sinkTables: [`${target.schema}.${target.relation}`],
  };
}
