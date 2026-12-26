/**
 * Owned concern: lower only complete branches of one authorized Flow selection.
 * @baseline ADR-0064: each workload retains its original semantic authority.
 * @decision The Planner owns dependency closure. Compare full coverage before projection.
 * @consequence A failed, missing or overlapping destination cannot yield a partial plan.
 * @version 1.0.0
 */
import {
  DVT_REJECTIONS,
  DvtOperationalRunWorkloadV1Schema,
  DvtOperationalPreviewWorkloadV1Schema,
  type DvtOperationalRunWorkloadV1,
  type ExecutableSubgraph,
  type GenericGraphSourceV1,
} from '@dvt/contracts';

import { compareGraphIds } from '../compareGraphIds.js';
import type { DvtOperationalWorkloadProjectionResult } from '../dvtOperationalWorkloadProjector.js';
import type { AuthorizedExecutableSubgraphResolution } from '../resolveAuthorizedExecutableSubgraph.js';

import {
  includesPublishedInputs,
  publicationTopology,
  requiredPublications,
} from './postgresPublicationTopology.js';

type Approved = Extract<AuthorizedExecutableSubgraphResolution, { ok: true }>['value'];
type Branch = Pick<ExecutableSubgraph, 'nodeIds' | 'edgeIds'> & { readonly root: string };
type Project = (branch: Branch) => Promise<DvtOperationalWorkloadProjectionResult>;

function covers(expected: readonly string[], actual: readonly string[]): boolean {
  const ids = new Set(actual);
  return ids.size === expected.length && expected.every((id) => ids.has(id));
}

function branchesOf(
  graph: Approved,
  derive: (root: string) => ExecutableSubgraph
): Branch[] | undefined {
  const roots = [...graph.selection.nodeIds].sort(compareGraphIds);
  if (roots.length === 1)
    return [{ root: roots[0]!, nodeIds: graph.nodeIds, edgeIds: graph.edgeIds }];
  if (graph.selection.mode !== 'upstream') return undefined;
  const branches: Branch[] = [];
  for (const root of roots) {
    const branch = derive(root);
    if (!branch.executable || !branch.nodeIds.includes(root)) return undefined;
    branches.push({ root, nodeIds: branch.nodeIds, edgeIds: branch.edgeIds });
  }
  if (
    !covers(
      graph.nodeIds,
      branches.flatMap((b) => b.nodeIds)
    )
  )
    return undefined;
  if (
    !covers(
      graph.edgeIds,
      branches.flatMap((b) => b.edgeIds)
    )
  )
    return undefined;
  return branches;
}

function assemblePublications(
  graphs: readonly GenericGraphSourceV1[],
  draft: Approved['authorizedDraft']['draft']
): DvtOperationalWorkloadProjectionResult {
  const nodes = graphs.flatMap((graph) => graph.nodes);
  const workloads: DvtOperationalRunWorkloadV1[] = [];
  for (const node of nodes) {
    const parsed = DvtOperationalRunWorkloadV1Schema.safeParse(node.stepTypeConfig);
    if (!parsed.success) {
      if (
        nodes.length === 1 &&
        DvtOperationalPreviewWorkloadV1Schema.safeParse(node.stepTypeConfig).success
      )
        return { ok: true, graphSource: graphs[0]! };
      return { ok: false, ...DVT_REJECTIONS.runIntentRequired };
    }
    const required = requiredPublications(draft, node.nodeId);
    workloads.push(required ? { ...parsed.data, requiredPublications: required } : parsed.data);
  }
  const topology = publicationTopology(workloads);
  if (!topology.ok) return topology;
  if (!includesPublishedInputs(draft, workloads))
    return { ok: false, ...DVT_REJECTIONS.runDependentTarget };
  const ordered = nodes.map((node, index) => ({
    ...node,
    stepTypeConfig: workloads[index]!,
    dependsOn: [...topology.dependencies.get(node.nodeId)!],
  }));
  return { ok: true, graphSource: { ...graphs[0]!, nodes: ordered } };
}

function includesRequirements(
  draft: Approved['authorizedDraft']['draft'],
  branches: readonly Branch[]
): boolean {
  const roots = new Set(branches.map((branch) => branch.root));
  return branches.every(({ root }) =>
    (requiredPublications(draft, root) ?? []).every((id) => roots.has(id))
  );
}

export async function projectPostgresPublications(
  graph: Approved,
  derive: (root: string) => ExecutableSubgraph,
  project: Project
): Promise<DvtOperationalWorkloadProjectionResult> {
  const branches = branchesOf(graph, derive);
  if (!branches?.length) return { ok: false, ...DVT_REJECTIONS.previewWorkloadProjectionFailed };
  const { draft } = graph.authorizedDraft;
  if (!includesRequirements(draft, branches))
    return { ok: false, ...DVT_REJECTIONS.runDependentTarget };
  const graphs: GenericGraphSourceV1[] = [];
  for (const branch of branches) {
    const projected = await project(branch);
    if (!projected.ok) return projected;
    const { nodes } = projected.graphSource;
    if (nodes.length !== 1 || nodes[0]!.nodeId !== branch.root)
      return { ok: false, ...DVT_REJECTIONS.projectionStale };
    graphs.push(projected.graphSource);
  }
  return assemblePublications(graphs, draft);
}
