/**
 * Owned concern: admit the complete set of PostgreSQL outputs and their exact dependencies.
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
  resolveDvtPostgresPublication,
  type DvtOperationalRejection,
  type DvtOperationalRunWorkloadV1,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

import type { RunExecutionContextPreparation } from '../../ports/runExecutionContextPreparer.js';

import { publicationTopology } from './postgresPublicationTopology.js';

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
    if (!isPostgresPublication(step))
      return { ok: false, ...DVT_REJECTIONS.runWorkloadCountInvalid };
    const parsed = DvtOperationalRunWorkloadV1Schema.safeParse(step.stepTypeConfig);
    if (!parsed.success) return { ok: false, ...DVT_REJECTIONS.runIntentRequired };
    if (step.stepId !== resolveDvtPostgresPublication(parsed.data).nodeId)
      return { ok: false, ...DVT_REJECTIONS.projectionStale };
    workloads.push(parsed.data);
  }
  return verifyTopology(steps, workloads);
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

function verifyTopology(steps: readonly Step[], workloads: readonly Workload[]): Selection {
  const topology = publicationTopology(workloads);
  if (!topology.ok) return topology;
  const admitted = new Set<string>();
  for (const { stepId, dependsOn } of steps) {
    const expected = topology.dependencies.get(stepId)!;
    const complete = expected.every((id) => dependsOn.includes(id));
    const ordered = dependsOn.every((id) => admitted.has(id));
    const sameCount = expected.length === dependsOn.length;
    if (![complete, ordered, sameCount].every(Boolean))
      return { ok: false, ...DVT_REJECTIONS.runDependentTarget };
    admitted.add(stepId);
  }
  return { ok: true, workloads };
}

export function postgresRunSelection(input: RunExecutionContextPreparation): Selection {
  const result = readPostgresWorkloads(input.plan.steps);
  if (!result.ok) return result;
  if (!matchesRoots(input, result.workloads))
    return { ok: false, ...DVT_REJECTIONS.projectionStale };
  return result;
}
