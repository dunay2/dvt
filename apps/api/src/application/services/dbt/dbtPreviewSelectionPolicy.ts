/**
 * Owned concern: validate file-authoritative Preview input integrity without IO or inferred SQL semantics.
 * @decision Keep canonical graph/provenance integrity checks pure and reuse full target equality.
 * @consequence Browser graph semantics or partial identities cannot replace server evidence.
 */
import type {
  DbtProjectFilesProvenance,
  DbtProjectGraphProjection,
  GenericGraphSourceV1,
} from '@dvt/contracts';
import { eligibleDbtFileNodes } from '@dvt/contracts';

import { compareGraphIds } from '../compareGraphIds.js';
import { sameExecutionTarget } from '../dbtPlanExecutionBinding.js';
import type { ExecutableSubgraphSelectionRejection } from '../resolveAuthorizedExecutableSubgraph.js';

function sameRevision(
  projection: DbtProjectGraphProjection,
  provenance: DbtProjectFilesProvenance
) {
  const revision = projection.projectRevision;
  if (projection.freshness !== 'fresh' || !projection.capabilities.canPreview) return false;
  if (revision.projectRoot !== provenance.projectRoot) return false;
  return (
    revision.contentSetSha256 === provenance.contentSetSha256 &&
    projection.analysisSha256 === provenance.analysisSha256 &&
    revision.dbtVersion === provenance.dbtVersion
  );
}

function sameAuthority(
  { authority, canvasId }: DbtProjectGraphProjection['authorityBinding'],
  provenance: DbtProjectFilesProvenance
) {
  return (
    authority.kind === 'dbt-project-files' &&
    authority.projectRoot === provenance.projectRoot &&
    canvasId === provenance.canvasId
  );
}

export function findProvenanceMismatch(
  projection: DbtProjectGraphProjection,
  provenance: DbtProjectFilesProvenance
): string | null {
  if (!sameAuthority(projection.authorityBinding, provenance)) {
    return 'The active Canvas authority no longer matches the previewed dbt project.';
  }
  if (!sameRevision(projection, provenance)) {
    return 'The analyzed dbt project revision no longer matches the preview provenance.';
  }
  if (
    projection.executionTarget == null ||
    !sameExecutionTarget(projection.executionTarget, provenance.executionTarget)
  ) {
    return 'The server-owned dbt execution target no longer matches the preview provenance.';
  }
  return null;
}

export function buildAuthoritativeGraph(
  graph: GenericGraphSourceV1,
  selectedUniqueIds: readonly string[]
): { readonly ok: true; readonly value: GenericGraphSourceV1 } | ReturnType<typeof reject> {
  const selected = new Set(selectedUniqueIds);
  const nodes = eligibleDbtFileNodes(graph, selectedUniqueIds).filter((node) =>
    selected.has(node.nodeId)
  );
  if (!nodes.length || nodes.length !== selectedUniqueIds.length) {
    return reject(
      'dbt_project_selected_resource_not_executable',
      'Choose distinct executable resources in the active dbt project.'
    );
  }
  for (const node of nodes) {
    const missing = node.dependsOn.find((id) => !selected.has(id));
    if (missing !== undefined)
      return reject(
        'dbt_project_dependency_gap',
        `Selected dbt resource ${node.nodeId} is missing executable dependency ${missing}.`
      );
  }
  return { ok: true, value: { ...graph, nodes } };
}

export function sameGraphSource(
  actual: GenericGraphSourceV1,
  expected: GenericGraphSourceV1
): boolean {
  return (
    JSON.stringify(normalizeGraphSource(actual)) === JSON.stringify(normalizeGraphSource(expected))
  );
}

function normalizeGraphSource(graphSource: GenericGraphSourceV1): unknown {
  return {
    kind: graphSource.kind,
    sourceFamily: graphSource.sourceFamily,
    sourceVersion: graphSource.sourceVersion,
    nodes: graphSource.nodes
      .map((node) => ({
        nodeId: node.nodeId,
        stepKind: node.stepKind,
        dependsOn: [...node.dependsOn].sort(compareGraphIds),
        ...(node.stepTypeConfig === undefined ? {} : { stepTypeConfig: node.stepTypeConfig }),
        ...(node.metadata === undefined
          ? {}
          : {
              metadata: {
                ...(node.metadata.displayName === undefined
                  ? {}
                  : { displayName: node.metadata.displayName }),
                ...(node.metadata.sourceRef === undefined
                  ? {}
                  : { sourceRef: node.metadata.sourceRef }),
                ...(node.metadata.tags === undefined
                  ? {}
                  : {
                      tags: Object.fromEntries(
                        Object.entries(node.metadata.tags).sort(([left], [right]) =>
                          compareGraphIds(left, right)
                        )
                      ),
                    }),
              },
            }),
      }))
      .sort((left, right) => compareGraphIds(left.nodeId, right.nodeId)),
  };
}

export function sameStringSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const sortedLeft = [...left].sort(compareGraphIds);
  const sortedRight = [...right].sort(compareGraphIds);
  return sortedLeft.every((value, index) => value === sortedRight[index]);
}

export function reject(
  cause: string,
  reason: string
): {
  readonly ok: false;
  readonly rejection: ExecutableSubgraphSelectionRejection;
} {
  return {
    ok: false,
    rejection: { code: 'REJECTED', cause, reason },
  };
}
