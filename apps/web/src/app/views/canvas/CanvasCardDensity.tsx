/** Coordinate automatic zoom density and a manual disclosure for the active Canvas. */
import { Button } from '../../components/ui/button';
import { FoldVertical } from 'lucide-react';
import styles from './CanvasViewportSurfaceView.module.css';
import { useCanvasDisclosure } from './useCanvasDisclosure';
import { useCallback } from 'react';
import { useCanvasDocumentValue } from './useCanvasDocumentValue';
import type { CanvasViewCopy } from './canvasCopy.types';

import type { SourceDisplay } from './canvasFlowSourceGroups';

const overviewZoom = 0.7;

export function useCanvasCardDensity(canvasId: string | undefined, initialZoom = 1) {
  const [automatic, setAutomatic] = useCanvasDocumentValue(canvasId, initialZoom < overviewZoom);
  const onZoom = useCallback(
    (value: number) => {
      setAutomatic(() => value < overviewZoom);
    },
    [setAutomatic]
  );
  const manual = useCanvasDisclosure(canvasId == null ? undefined : 'canvas:' + canvasId);
  const compact = manual.compact ?? automatic;
  const { compact: files, setCompact: setFiles } = useCanvasDisclosure(
    canvasId == null ? undefined : 'dbt-sources:' + canvasId
  );
  const toggleFileSources = useCallback(
    () => setFiles(files === false ? null : false),
    [files, setFiles]
  );
  const expanded = files === false ? 'expanded' : 'default';
  const sourceDisplay: SourceDisplay = compact ? 'group' : expanded;
  return {
    sourceDisplay,
    fileSources: expanded === 'default',
    restore: (value: boolean, fileSources: boolean, nextZoom: number) => {
      onZoom(nextZoom);
      manual.setCompact(value);
      setFiles(fileDisclosure(fileSources));
    },
    toggleFileSources,
    compact,
    onZoom,
    toggle: () => {
      if (compact) setFiles(false);
      manual.setCompact(compact === automatic ? !compact : null);
    },
  };
}

export function CanvasCardDensityControl({
  density,
  copy,
}: Readonly<{
  density: ReturnType<typeof useCanvasCardDensity>;
  copy: CanvasViewCopy;
}>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={styles.cardDensity}
      data-slot="canvas-card-density"
      title={density.compact ? copy.canvasExpandCards : copy.canvasCompactCards}
      aria-label={copy.canvasCompactCards}
      aria-pressed={density.compact}
      onClick={density.toggle}
    >
      <FoldVertical aria-hidden="true" />
      {copy.canvasCompactCards}
    </Button>
  );
}

function fileDisclosure(group: boolean): false | null {
  return group ? null : false;
}
