/** Owned concern: present zoom controls for the relational-tree viewport. */
import type { useCanvasRelationalTreeViewport } from './useCanvasRelationalTreeViewport';
import { Minus, Plus, Scan } from 'lucide-react';
import {
  RelationalNavigationControls,
  type JoinScope,
} from './relational-layout/RelationalNavigationControls';

import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import { CANVAS_RELATIONAL_TREE_MAX_ZOOM } from './canvasRelationalTreeViewport';

export function CanvasRelationalTreeZoomControls({
  copy,
  viewport: { zoom, minimumZoom, changeZoom, fit, centerSelection },
  joinScope,
}: Readonly<{
  copy: CanvasRelationalTreeWorkbenchCopy;
  viewport: Pick<
    ReturnType<typeof useCanvasRelationalTreeViewport>,
    'zoom' | 'minimumZoom' | 'changeZoom' | 'fit' | 'centerSelection'
  >;
  joinScope?: JoinScope;
}>): JSX.Element {
  return (
    <div data-slot="canvas-relational-tree-zoom-controls" className="flex items-center gap-1">
      <button
        type="button"
        aria-label={copy.reactFlowZoomOutLabel}
        disabled={zoom <= minimumZoom}
        onClick={() => changeZoom(-0.15)}
        className="rounded p-1 hover:bg-(--surface-subtle) disabled:opacity-40"
      >
        <Minus className="size-4" />
      </button>
      <output
        data-slot="canvas-relational-tree-zoom"
        aria-live="polite"
        className="min-w-10 text-center font-mono text-[10px] tabular-nums text-(--text-muted)"
      >
        {Math.round(zoom * 100)}%
      </output>
      <button
        type="button"
        aria-label={copy.reactFlowFitViewLabel}
        data-slot="canvas-relational-tree-fit"
        onClick={fit}
        className="rounded p-1 hover:bg-(--surface-subtle)"
      >
        <Scan className="size-4" />
      </button>
      <button
        type="button"
        aria-label={copy.reactFlowZoomInLabel}
        disabled={zoom >= CANVAS_RELATIONAL_TREE_MAX_ZOOM}
        onClick={() => changeZoom(0.15)}
        className="rounded p-1 hover:bg-(--surface-subtle) disabled:opacity-40"
      >
        <Plus className="size-4" />
      </button>
      <RelationalNavigationControls scope={joinScope} onCenter={centerSelection} />
    </div>
  );
}
