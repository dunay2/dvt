/** Render existing Preview candidates as a keyboard-operable Canvas selection. */
import { TriangleAlert } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useCanvasInteractionStore } from '../../stores/canvasInteractionStore';
import type { PlanRunReadinessReadModel } from './canvasPlanReadiness';
import styles from './CanvasViewportSurfaceView.module.css';

export function CanvasPreviewOutputChoices({
  diagnostic,
  canSelect,
  onSelect,
}: Readonly<{
  diagnostic: NonNullable<PlanRunReadinessReadModel['diagnostic']>;
  canSelect: boolean;
  onSelect: (id: string) => void;
}>): JSX.Element {
  const outputs = canSelect ? (diagnostic.outputCandidates ?? []) : [];
  const setSelectedNodes = useCanvasInteractionStore((state) => state.setSelectedNodes);
  return (
    <aside
      className={styles.previewChoices}
      data-selecting={outputs.length > 1}
      data-slot="canvas-preview-output-choices"
      tabIndex={outputs.length === 0 ? -1 : undefined}
    >
      <p>
        {outputs.length <= 1 && <TriangleAlert aria-hidden="true" />}
        {diagnostic.message}
      </p>
      {outputs.length > 0 ? (
        <div className={styles.previewChoicesActions}>
          {outputs.map(({ id, name }) => (
            <Button
              key={id}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedNodes([id]);
                onSelect(id);
              }}
            >
              {name}
            </Button>
          ))}
        </div>
      ) : null}
    </aside>
  );
}
