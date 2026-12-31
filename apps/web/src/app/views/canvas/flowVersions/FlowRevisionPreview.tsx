/** Inspect a Git graph in its own camera without connecting editor or execution commands. */
import { useMemo, useRef } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import type { WorkspaceGraphAuthoringCanvasWorkspace as Flow } from '@dvt/contracts';

import { CanvasGraphSurface } from '../CanvasGraphSurface';
import { CanvasDocumentLayout } from '../CanvasDocumentLayout';
import { useCanvasDocumentFraming } from '../useCanvasViewportLifecycle';
import { resolveCanvasViewCopy } from '../canvasCopyCatalog';
import type { FlowVersionCopy } from './flowVersionCopy';
import { previewGraph } from './flowLayout';
import styles from './FlowVersion.module.css';

type Props = Readonly<{ flow: Flow; copy: FlowVersionCopy }>;
function ReviewGraph({ flow }: Pick<Props, 'flow'>) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const { nodes, edges } = useMemo(() => previewGraph(flow), [flow]);
  const framing = useCanvasDocumentFraming({
    canvasId: flow.canvas.id,
    viewport: null,
    nodes,
    viewportRef,
  });
  return (
    <div ref={viewportRef} className={styles.viewport}>
      <CanvasGraphSurface
        copy={resolveCanvasViewCopy()}
        nodes={nodes}
        edges={edges}
        onControl={framing.onControl}
        onMoveStart={framing.onMoveStart}
        onMoveEnd={framing.onMoveEnd}
      >
        <CanvasDocumentLayout nodes={nodes} fitInitial={framing.fitInitial} />
      </CanvasGraphSurface>
    </div>
  );
}

function Details({ flow, copy }: Props) {
  const names = new Map(flow.nodes.map(({ id, name }) => [id, name]));
  return (
    <details className={styles.details}>
      <summary>{copy.details}</summary>
      <ul>
        {flow.nodes.map((node) => (
          <li key={node.id}>
            <strong>{node.name}</strong> · {node.kind}
          </li>
        ))}
      </ul>
      <ul>
        {flow.edges.map(({ id, sourceId, targetId }) => (
          <li key={id}>
            {(names.get(sourceId) ?? sourceId) + ' → ' + (names.get(targetId) ?? targetId)}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function FlowRevisionPreview({ flow, copy }: Props) {
  const { layout, title } = flow.canvas;
  return (
    <section className={styles.preview} data-slot="flow-revision-preview" aria-label={copy.graph}>
      <header className={styles.meta}>
        <strong>{title}</strong>
        <span>
          {copy.nodes} · {flow.nodes.length}
        </span>
        <span>
          {copy.edges} · {flow.edges.length}
        </span>
        {layout && (
          <>
            <span>
              {copy.zoom} · {Math.round(layout.viewport.zoom * 100)}%
            </span>
            <span>{layout.compact ? copy.compact : copy.expanded}</span>
          </>
        )}
      </header>
      {flow.nodeIds.length ? (
        <ReactFlowProvider>
          <ReviewGraph flow={flow} />
        </ReactFlowProvider>
      ) : (
        <p>{copy.emptyGraph}</p>
      )}
      <Details flow={flow} copy={copy} />
    </section>
  );
}
