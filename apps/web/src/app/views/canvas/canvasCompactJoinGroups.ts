/** Project JOIN groups without rewriting operands or the source occurrences they contain. */
import { collapseColumns } from './canvasCompactColumns';
import type { CanvasRelationalTreeLayout } from './canvasRelationalTreeGeometry';
import { measureCanvasRelationalBounds } from './canvasRelationalTreeGeometryMetrics';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import { projectCanonicalRelationEdges } from './relational-layout/relationalTreeEdgeProjection';

import {
  canFoldJoinInput,
  indexJoinTopology,
  joinReferenceEdges,
  isJoin,
  type JoinTopology,
} from './canvasJoinGroupTopology';

const compactJoinHeight = 120;

export type CanvasCompactJoinGroup = Readonly<{
  inputs: readonly CanvasRelationalTreeNode[];
  stages: readonly CanvasRelationalTreeNode[];
}>;

function groupOwner(start: string, graph: JoinTopology, cache: Map<string, boolean>): string {
  let owner = start;
  while (canFoldJoinInput(owner, graph, cache)) {
    const next = graph.consumers.get(owner)?.values().next().value;
    if (next == null || !isJoin(graph.byId.get(next))) break;
    owner = next;
  }
  return owner;
}

function collectGroup(
  owner: string,
  graph: JoinTopology,
  cache: Map<string, boolean>,
  hidden: Set<string>
): CanvasCompactJoinGroup {
  const inputs: CanvasRelationalTreeNode[] = [];
  const stages: CanvasRelationalTreeNode[] = [];
  function visitStage(id: string): void {
    for (const input of graph.inputs.get(id) ?? []) {
      if (input == null) continue;
      const node = graph.byId.get(input);
      if (node == null) continue;
      const internal = canFoldJoinInput(input, graph, cache);
      if (internal) hidden.add(input);
      if (internal && isJoin(node)) visitStage(input);
      else inputs.push(node);
    }
    stages.push(graph.byId.get(id)!);
  }
  visitStage(owner);
  return { inputs, stages };
}

export function projectCanvasCompactJoinLayout(
  layout: CanvasRelationalTreeLayout,
  staged: readonly CanvasStagedOperation[],
  compact: ReadonlySet<string>,
  previous?: CanvasRelationalTreeLayout['expansionFrame']
) {
  const groups = new Map<string, CanvasCompactJoinGroup>();
  if (compact.size === 0) return { layout, groups };
  const graph = indexJoinTopology(layout.nodes, staged);
  const folded = new Map<string, boolean>();
  const hidden = new Set<string>();
  for (const id of compact) {
    if (!isJoin(graph.byId.get(id))) continue;
    const owner = groupOwner(id, graph, folded);
    if (!groups.has(owner)) groups.set(owner, collectGroup(owner, graph, folded, hidden));
  }
  if (groups.size === 0) return { layout, groups };
  const redirects = joinReferenceEdges(groups.keys(), graph);
  return { layout: collapseJoinGeometry(layout, groups, hidden, redirects, previous), groups };
}

function collapseJoinGeometry(
  layout: CanvasRelationalTreeLayout,
  groups: ReadonlyMap<string, CanvasCompactJoinGroup>,
  hidden: ReadonlySet<string>,
  redirects: ReadonlyMap<string, string>,
  previous?: CanvasRelationalTreeLayout['expansionFrame']
): CanvasRelationalTreeLayout {
  const visible = layout.nodes.flatMap((placed) => {
    const id = placed.node.relationId;
    if (id == null) return [placed];
    if (hidden.has(id) || redirects.has(placed.node.locator)) return [];
    return [groups.has(id) ? { ...placed, height: compactJoinHeight } : placed];
  });
  const { nodes, output, expansionFrame } = collapseColumns(layout, visible, previous);
  const cards = output == null ? nodes : [...nodes, output];
  return {
    ...layout,
    ...measureCanvasRelationalBounds(cards),
    nodes,
    output,
    expansionFrame,
    edges: projectCanonicalRelationEdges(nodes, redirects),
  };
}
