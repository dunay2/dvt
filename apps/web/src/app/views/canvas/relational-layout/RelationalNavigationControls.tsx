/** Owned concern: expose arrange and fold cards in the same model layout session. */
import { useMemo } from 'react';
import { RelationalDetailControls } from './RelationalDetailControls';
import { LocateFixed, LayoutGrid, Maximize2, Minimize2 } from 'lucide-react';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { useRelationalLayout } from './RelationalLayoutSession';
import { resolveCanvasSemanticEditorCopy } from '../canvasSemanticEditorCopy';
import { canvasJoinIds } from '../canvasJoinGroupTopology';
import type { CanvasRelationalTreeNode } from '../canvasRelationalTreeProjection';
import type { CanvasStagedOperation } from '../canvasStagedOperation';

export type JoinScope = Readonly<{
  root: CanvasRelationalTreeNode | null;
  onExpand?: (locator: string) => void;
  stagedOperations?: readonly CanvasStagedOperation[];
}>;

function CompactJoinControl({ root, stagedOperations }: JoinScope) {
  const { compactJoins, setCompactJoins } = useRelationalLayout();
  const language = useApplicationLanguageStore((state) => state.language);
  const joins = useMemo(() => canvasJoinIds(root, stagedOperations), [root, stagedOperations]);
  if (!joins.size) return null;
  const compact = [...joins].some((id) => compactJoins.has(id));
  const labels = resolveCanvasSemanticEditorCopy(language).joinRecovery;
  const label = compact ? labels.expandJoins : labels.compactJoins;
  const Icon = compact ? Maximize2 : Minimize2;
  return (
    <button
      type="button"
      data-slot="canvas-relational-compact-all"
      title={label}
      aria-label={labels.compactJoins}
      aria-pressed={compact}
      className="rounded p-1 hover:bg-(--surface-subtle) aria-pressed:bg-(--surface-subtle)"
      onClick={() => setCompactJoins(compact ? new Set() : joins)}
    >
      <Icon aria-hidden="true" className="size-4" />
    </button>
  );
}

export function RelationalNavigationControls({
  scope,
  onCenter,
}: Readonly<{ scope?: JoinScope; onCenter?: () => void }>) {
  const { arrange } = useRelationalLayout();
  const language = useApplicationLanguageStore((state) => state.language);
  const { centerSelection, arrangeCards: label } = resolveCanvasSemanticEditorCopy(language);
  return (
    <>
      {onCenter && (
        <button
          type="button"
          data-slot="canvas-relational-tree-center"
          aria-label={centerSelection}
          title={centerSelection}
          onClick={onCenter}
          className="rounded p-1 hover:bg-(--surface-subtle)"
        >
          <LocateFixed className="size-4" aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        data-slot="canvas-relational-tree-arrange"
        aria-label={label}
        title={label}
        onClick={arrange}
        className="rounded p-1 hover:bg-(--surface-subtle)"
      >
        <LayoutGrid className="size-4" />
      </button>
      {scope && <RelationalDetailControls {...scope} />}
      {scope && <CompactJoinControl {...scope} />}
    </>
  );
}
