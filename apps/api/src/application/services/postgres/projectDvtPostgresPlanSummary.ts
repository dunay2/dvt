/** Derive both Preview and Run scope from every validated PostgreSQL publication. */
import {
  resolveDvtPostgresPublication,
  type ExecutionPlan,
  type PlanPreviewSummary,
  type DvtOperationalRunWorkloadV1,
} from '@dvt/contracts';

import { sameScope } from '../runModelSelection.js';

import { readPostgresWorkloads, publicationConflict } from './postgresRunSelection.js';

export type PostgresPublicationPlan = Readonly<{
  workloads: readonly DvtOperationalRunWorkloadV1[];
  summary: PlanPreviewSummary;
}>;

export function readPostgresPublicationPlan(
  plan: ExecutionPlan
): PostgresPublicationPlan | undefined {
  const result = readPostgresWorkloads(plan.steps);
  if (!result.ok || publicationConflict(result.workloads)) return undefined;
  return summarize(plan, result.workloads);
}

function summarize(
  plan: ExecutionPlan,
  workloads: readonly DvtOperationalRunWorkloadV1[]
): PostgresPublicationPlan | undefined {
  const { canvasId, draftRevision } = workloads[0]!.graph;
  const nodes = new Set<string>();
  const sourceTables: string[] = [];
  const sinkTables: string[] = [];
  for (const workload of workloads) {
    if (!sameScope(workload.scope, plan.metadata.ownership)) return undefined;
    if (workload.graph.canvasId !== canvasId || workload.graph.draftRevision !== draftRevision)
      return undefined;
    for (const id of workload.graph.selectedNodeIds) nodes.add(id);
    for (const { schema, table } of workload.targetProjection.sourceSchemas)
      sourceTables.push(`${schema}.${table}`);
    const { target } = resolveDvtPostgresPublication(workload);
    sinkTables.push(`${target.schema}.${target.relation}`);
  }
  return {
    workloads,
    summary: {
      executor: 'postgres',
      nodeCount: nodes.size,
      stepCount: workloads.length,
      sourceTables,
      sinkTables,
    },
  };
}

export function projectDvtPostgresPlanSummary(plan: ExecutionPlan): PlanPreviewSummary | undefined {
  return readPostgresPublicationPlan(plan)?.summary;
}
