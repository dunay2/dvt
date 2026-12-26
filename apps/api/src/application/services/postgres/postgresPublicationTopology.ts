/** Derive dependencies for the protected PostgreSQL publication set from physical identities. */
import {
  DVT_REJECTIONS,
  effectivePublicationRequirements,
  DvtTransformResultTargetV1Schema,
  DvtPostgresRelationTargetV1Schema,
  dvtPostgresPublicationDependencies,
  dvtPostgresTargetKey,
  resolveDvtPostgresPublication,
  type DvtOperationalRejection,
  type DvtOperationalRunWorkloadV1 as Workload,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { resolvePostgresWorkspaceNodeInstances } from '@dvt/postgres-projection';

import { compareGraphIds } from '../compareGraphIds.js';

type Topology =
  | Readonly<{ ok: true; dependencies: ReadonlyMap<string, readonly string[]> }>
  | (Readonly<{ ok: false }> & DvtOperationalRejection);

export function publicationTopology(workloads: readonly Workload[]): Topology {
  const connections = new Set(workloads.map((workload) => workload.connectionRef.connectionId));
  if (connections.size !== 1) return { ok: false, ...DVT_REJECTIONS.runConnectionUnavailable };
  const targets = workloads.map((workload) => {
    const { nodeId, target } = resolveDvtPostgresPublication(workload);
    return { stepId: nodeId, schema: target.schema, relation: target.relation };
  });
  if (new Set(targets.map(dvtPostgresTargetKey)).size !== workloads.length)
    return { ok: false, ...DVT_REJECTIONS.runTargetDuplicate };
  const dependencies = new Map<string, readonly string[]>();
  for (const [index, workload] of workloads.entries()) {
    const { stepId } = targets[index]!;
    const parents = dvtPostgresPublicationDependencies(workload, targets);
    if (!parents) return { ok: false, ...DVT_REJECTIONS.runDependentTarget };
    dependencies.set(stepId, parents.stepIds.sort(compareGraphIds));
  }
  return { ok: true, dependencies };
}

type Draft = WorkspaceGraphAuthoringDraft;
type Node = Draft['nodes'][number];

export function requiredPublications(draft: Draft, publicationId: string): string[] | undefined {
  const rule = effectivePublicationRequirements(draft.canvas)?.find(
    (entry) => entry.publicationId === publicationId
  );
  return rule?.requires.slice().sort(compareGraphIds);
}

export function matchesPublicationRequirements(
  draft: Draft,
  workloads: readonly Workload[]
): boolean {
  return workloads.every((workload) => {
    const { nodeId } = resolveDvtPostgresPublication(workload);
    const expected = requiredPublications(draft, nodeId) ?? [];
    const actual = workload.requiredPublications ?? [];
    return actual.length === expected.length && expected.every((id, index) => id === actual[index]);
  });
}

function declaredTarget(node: Node) {
  if (node.pluginId !== 'dvt') return undefined;
  const config = node.metadata?.['config'];
  if (typeof config !== 'object' || config === null) return undefined;
  const fields = config as Record<string, unknown>;
  if (node.role === 'transform') {
    return DvtTransformResultTargetV1Schema.safeParse(fields['resultTarget']).data;
  }
  if (node.role !== 'output') return undefined;
  return DvtPostgresRelationTargetV1Schema.safeParse({
    schema: fields['schema'],
    relation: fields['table'],
    connectionRef: fields['connectionRef'],
  }).data;
}

export function includesPublishedInputs(draft: Draft, workloads: readonly Workload[]): boolean {
  const selected = new Set(workloads.map((w) => resolveDvtPostgresPublication(w).nodeId));
  const sources = workloads.flatMap((w) => w.targetProjection.sourceSchemas);
  const inputKeys = new Set(
    sources.map(({ schema, table }) => dvtPostgresTargetKey({ schema, relation: table }))
  );
  const connection = workloads[0]!.connectionRef.connectionId;
  const visible = new Set(draft.nodeIds);
  const nodes = resolvePostgresWorkspaceNodeInstances(draft.nodes);
  return nodes
    .filter((node) => visible.has(node.id))
    .every((node) => {
      const target = declaredTarget(node);
      if (!target || target.connectionRef.connectionId !== connection) return true;
      return !inputKeys.has(dvtPostgresTargetKey(target)) || selected.has(node.id);
    });
}
