/**
 * Owned concern: admit the complete set of independent PostgreSQL outputs.
 * @baseline ADR-0066: each publication has exactly one physical destination.
 * @decision Validate the whole selection before any credential or provider access.
 * @consequence No prefix, duplicate destination or mixed plan can be dispatched.
 * @version 1.0.0
 */
import {
  DVT_POSTGRES_MAX_PUBLICATIONS,
  DVT_REJECTIONS,
  DvtOperationalRunWorkloadV1Schema,
  KNOWN_STEP_KINDS,
  dvtPostgresTargetKey,
  resolveDvtPostgresPublication,
  type DvtOperationalRejection,
  type DvtOperationalRunWorkloadV1,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

import type { RunExecutionContextPreparation } from '../../ports/runExecutionContextPreparer.js';

type Workload = DvtOperationalRunWorkloadV1;
type Selection =
  | Readonly<{ ok: true; workloads: readonly Workload[] }>
  | (Readonly<{ ok: false }> & DvtOperationalRejection);
type Step = RunExecutionContextPreparation['plan']['steps'][number];

export function isPostgresPublication(step: Step): boolean {
  return step.kind === KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD;
}

export function readPostgresWorkloads(steps: readonly Step[]): Selection {
  if (steps.length === 0 || steps.length > DVT_POSTGRES_MAX_PUBLICATIONS)
    return { ok: false, ...DVT_REJECTIONS.runWorkloadCountInvalid };
  const workloads: Workload[] = [];
  for (const step of steps) {
    if (!isPostgresPublication(step) || step.dependsOn.length > 0)
      return { ok: false, ...DVT_REJECTIONS.runWorkloadCountInvalid };
    const parsed = DvtOperationalRunWorkloadV1Schema.safeParse(step.stepTypeConfig);
    if (!parsed.success) return { ok: false, ...DVT_REJECTIONS.runIntentRequired };
    if (step.stepId !== resolveDvtPostgresPublication(parsed.data).nodeId)
      return { ok: false, ...DVT_REJECTIONS.projectionStale };
    workloads.push(parsed.data);
  }
  return { ok: true, workloads };
}

function sameDraft(
  workload: Workload,
  graph: Workload['graph'],
  scope: Workload['scope']
): boolean {
  return (
    workload.graph.canvasId === graph.canvasId &&
    workload.graph.draftRevision === graph.draftRevision &&
    jcsCanonicalize(workload.scope) === jcsCanonicalize(scope)
  );
}

function matchesRoots(
  { selection, scope }: RunExecutionContextPreparation,
  workloads: readonly Workload[]
): boolean {
  if (selection.mode !== 'explicit' || selection.nodeIds.length !== workloads.length) return false;
  const roots = new Set<string>(selection.nodeIds);
  const { graph } = workloads[0]!;
  return workloads.every(
    (workload) =>
      sameDraft(workload, graph, scope) &&
      roots.delete(resolveDvtPostgresPublication(workload).nodeId)
  );
}

export function publicationConflict(
  workloads: readonly Workload[]
): DvtOperationalRejection | undefined {
  const connections = new Set(workloads.map((workload) => workload.connectionRef.connectionId));
  if (connections.size !== 1) return DVT_REJECTIONS.runConnectionUnavailable;
  const targets = new Set(
    workloads.map((workload) =>
      dvtPostgresTargetKey(resolveDvtPostgresPublication(workload).target)
    )
  );
  if (targets.size !== workloads.length) return DVT_REJECTIONS.runTargetDuplicate;
  const readsPublication = workloads.some((workload) =>
    workload.targetProjection.sourceSchemas.some(({ schema, table }) =>
      targets.has(dvtPostgresTargetKey({ schema, relation: table }))
    )
  );
  return readsPublication ? DVT_REJECTIONS.runDependentTarget : undefined;
}

export function postgresRunSelection(input: RunExecutionContextPreparation): Selection {
  const result = readPostgresWorkloads(input.plan.steps);
  if (!result.ok) return result;
  if (!matchesRoots(input, result.workloads))
    return { ok: false, ...DVT_REJECTIONS.projectionStale };
  const conflict = publicationConflict(result.workloads);
  return conflict === undefined ? result : { ok: false, ...conflict };
}
