/** Measure newly adopted cards before paint. The resize observer owns subsequent size changes. */
import { useStore, type Node, type ReactFlowState } from '@xyflow/react';
import { useLayoutEffect } from 'react';
import { hasArea } from './useCanvasViewportLifecycle';

function cardElements(surface: HTMLElement) {
  const updates = new Map<string, { id: string; nodeElement: HTMLDivElement; force: boolean }>();
  for (const nodeElement of surface.querySelectorAll<HTMLDivElement>(
    '.react-flow__node[data-id]'
  )) {
    const id = nodeElement.dataset.id;
    if (id && nodeElement.closest('.react-flow') === surface) {
      updates.set(id, { id, nodeElement, force: false });
    }
  }
  return updates;
}

// The renderer adopts controlled nodes after the parent commits. Two documents can
// own different layouts for exactly the same node ids.
function mountedSurface(state: ReactFlowState, nodes: readonly Node[]) {
  if (state.nodesInitialized || nodes.length === 0) return null;
  if (state.nodes !== nodes || !state.panZoom) return null;
  return state.width && state.height ? state.domNode : null;
}

export function CanvasDocumentLayout({
  nodes,
  fitInitial,
}: Readonly<{ nodes: readonly Node[]; fitInitial: () => void }>): null {
  const surface = useStore((state) => mountedSurface(state, nodes));
  const measure = useStore((state) => state.updateNodeInternals);
  useLayoutEffect(() => {
    // React Flow can report fallback dimensions before this pane participates in layout.
    if (!surface || !hasArea(surface)) return;
    const cards = cardElements(surface);
    if (!cards.size) return;
    if (nodes.some((node) => !node.hidden && !cards.has(node.id))) return;
    // Queue the camera before measurement. A later fit would require another animation frame.
    fitInitial();
    measure(cards);
  }, [fitInitial, measure, nodes, surface]);
  return null;
}
