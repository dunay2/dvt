import { Plus } from 'lucide-react';
import type { CanvasRelationalTreePlacedEdge } from '../canvasRelationalTreeGeometry';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from '../canvasSemanticEditorCopy';
import styles from './RelationalEdgeAction.module.css';

/** The symmetric cubic places its midpoint exactly halfway between its ports. */
export function RelationalInsertionPoint({
  edge,
  open,
}: Readonly<{ edge: CanvasRelationalTreePlacedEdge; open: () => void }>) {
  const language = useApplicationLanguageStore((s) => s.language);
  const label = resolveCanvasSemanticEditorCopy(language).connections.insert;
  return (
    <foreignObject
      className={styles.point}
      x={(edge.fromX + edge.toX) / 2 - 12}
      y={(edge.fromY + edge.toY) / 2 - 12}
      width={24}
      height={24}
    >
      <button
        type="button"
        className={styles.action}
        data-slot="canvas-insert-point"
        aria-label={label}
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.stopPropagation();
          event.preventDefault();
          if (!event.repeat) event.currentTarget.click();
        }}
        onClick={(event) => {
          event.stopPropagation();
          open();
        }}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </foreignObject>
  );
}
