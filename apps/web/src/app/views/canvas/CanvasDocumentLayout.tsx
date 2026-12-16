/** Measure the opening layout once. React Flow's resize observer owns subsequent edits. */
import { useStore, type Node, type ReactFlowState } from '@xyflow/react';
import { useLayoutEffect, useRef } from 'react';

function cardElements(surface: HTMLElement) {
  const updates = new Map<string, { id: string; nodeElement: HTMLDivElement; force: boolean }>();
  for (const nodeElement of surface.querySelectorAll<HTMLDivElement>(
    '.react-flow__node[data-id]'
  )) {
    const id = nodeElement.dataset.id;
    if (id && nodeElement.closest('.react-flow') === surface) {
      updates.set(id, { id, nodeElement, force: true });
    }
  }
  return updates;
}

// The renderer adopts controlled nodes after the parent commits. Two documents can
// own different layouts for exactly the same node ids.
function mountedSurface(state: ReactFlowState, nodes: readonly Node[]) {
  if (state.nodes !== nodes || !state.panZoom) return null;
  return state.width && state.height ? state.domNode : null;
}

export function CanvasDocumentLayout({
  nodes,
  fitInitial,
}: Readonly<{ nodes: readonly Node[]; fitInitial: () => void }>): null {
  const prepared = useRef(false);
  const surface = useStore((state) => mountedSurface(state, nodes));
  const measure = useStore((state) => state.updateNodeInternals);
  useLayoutEffect(() => {
    if (prepared.current || !surface) return;
    const cards = cardElements(surface);
    if (!cards.size) return;
    if (nodes.some((node) => !node.hidden && !cards.has(node.id))) return;
    prepared.current = true;
    // Queue the camera before measurement. A later fit would require another animation frame.
    fitInitial();
    measure(cards);
  }, [fitInitial, measure, nodes, surface]);
  return null;
}
