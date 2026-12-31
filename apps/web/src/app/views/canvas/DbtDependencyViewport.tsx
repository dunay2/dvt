/** Keep the dependency camera local while reusing the Canvas renderer and framing policy. */
import { ReactFlowProvider } from '@xyflow/react';
import { useRef, useMemo } from 'react';
import type { CodeInlineReferenceCopy } from '../code/codeViewCopy';
import type { CanvasViewCopy } from './canvasCopy.types';
import { CanvasDocumentLayout } from './CanvasDocumentLayout';
import { CanvasGraphSurface } from './CanvasGraphSurface';
import { DbtDependencyCard } from './DbtDependencyCard';
import type { DbtDependencyInspection } from './dbtDependencyInspection';
import { projectDependencyCards } from './dbtDependencyViewportProjection';
import { useCanvasDocumentFraming } from './useCanvasViewportLifecycle';
import styles from './DbtDependencyCanvas.module.css';

const nodeTypes = { dbtDependency: DbtDependencyCard };

type ViewportProps = Readonly<{
  graph: DbtDependencyInspection;
  labels: CodeInlineReferenceCopy;
  copy: CanvasViewCopy;
  onOpen: (path: string) => void;
}>;

function DependencyGraph({ graph, copy, labels, onOpen }: ViewportProps): JSX.Element {
  const viewportRef = useRef<HTMLDivElement>(null);
  const { nodes, edges } = useMemo(
    () => projectDependencyCards(graph, labels, onOpen),
    [graph, labels, onOpen]
  );
  const framing = useCanvasDocumentFraming({
    canvasId: graph.modelId,
    viewport: null,
    nodes,
    viewportRef,
  });
  return (
    <div ref={viewportRef} className={styles.viewport}>
      <CanvasGraphSurface
        copy={copy}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onControl={framing.onControl}
        onMoveStart={framing.onMoveStart}
        onMoveEnd={framing.onMoveEnd}
      >
        <CanvasDocumentLayout nodes={nodes} fitInitial={framing.fitInitial} />
      </CanvasGraphSurface>
    </div>
  );
}

export function DbtDependencyViewport(props: ViewportProps): JSX.Element {
  return (
    <ReactFlowProvider>
      <DependencyGraph {...props} />
    </ReactFlowProvider>
  );
}
