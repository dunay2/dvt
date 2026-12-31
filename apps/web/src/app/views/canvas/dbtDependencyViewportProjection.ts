/** Project fixed-size dependency cards into the shared left-to-right Canvas layout. */
import type { Node, Edge } from '@xyflow/react';
import type { CodeInlineReferenceCopy } from '../code/codeViewCopy';
import type { DbtDependencyInspection } from './dbtDependencyInspection';
import { getLayoutedElements } from './canvasGraphUtils';

export type DependencyCardData = Readonly<{
  name: string;
  label: string;
  input: boolean;
  output: boolean;
  source: boolean;
  focused: boolean;
  open?: () => void;
}>;

const cardSize = { width: 244, height: 72 };

function kindLabel(resource: unknown, copy: CodeInlineReferenceCopy): string {
  switch (resource) {
    case 'model':
      return copy.modelLabel;
    case 'source':
      return copy.sourceLabel;
    case 'snapshot':
      return copy.snapshotLabel;
    case 'seed':
      return copy.seedLabel;
    default:
      return String(resource ?? 'dbt');
  }
}

export function projectDependencyCards(
  graph: DbtDependencyInspection,
  copy: CodeInlineReferenceCopy,
  open: (path: string) => void
) {
  const nodes: Node<DependencyCardData>[] = graph.nodes.map((node) => {
    const path = graph.paths.get(node.id);
    const target = node.id === graph.modelId;
    return {
      id: node.id,
      type: 'dbtDependency',
      position: { x: 0, y: 0 },
      // Fixed dimensions guide Dagre. React Flow measures handles in CanvasDocumentLayout.
      ...cardSize,
      data: {
        name: node.name,
        source: node.metadata?.resourceType === 'source',
        label: kindLabel(node.metadata?.resourceType, copy),
        input: target && graph.edges.length > 0,
        output: !target,
        focused: node.id === graph.focusId,
        ...(path ? { open: () => open(path) } : {}),
      },
    };
  });
  const edges: Edge[] = graph.edges.map(({ id, sourceId, targetId }) => ({
    id,
    source: sourceId,
    target: targetId,
    type: 'smoothstep',
  }));
  return getLayoutedElements(nodes, edges, { nodeSize: cardSize, ranksep: 84, nodesep: 44 });
}
