/** Coordinate automatic zoom density and a manual disclosure for the active Canvas. */
import { ControlButton } from '@xyflow/react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useState } from 'react';
import type { CanvasViewCopy } from './canvasCopy.types';

const overviewZoom = 0.7;

export function useCanvasCardDensity(canvasId: string | undefined, initialZoom = 1) {
  const [automatic, setAutomatic] = useState(initialZoom < overviewZoom);
  const [manual, setManual] = useState<{ canvasId: string | undefined; compact: boolean } | null>(
    null
  );
  const compact = manual != null && manual.canvasId === canvasId ? manual.compact : automatic;
  return {
    compact,
    onZoom: (zoom: number) => setAutomatic(zoom < overviewZoom),
    toggle: () => setManual(compact === automatic ? { canvasId, compact: !compact } : null),
  };
}

export function CanvasCardDensityControl({
  density,
  copy,
}: Readonly<{
  density: ReturnType<typeof useCanvasCardDensity>;
  copy: CanvasViewCopy;
}>) {
  const Icon = density.compact ? Maximize2 : Minimize2;
  return (
    <ControlButton
      data-slot="canvas-card-density"
      title={density.compact ? copy.canvasExpandCards : copy.canvasCompactCards}
      aria-label={copy.canvasCompactCards}
      aria-pressed={density.compact}
      onClick={density.toggle}
    >
      <Icon aria-hidden="true" />
    </ControlButton>
  );
}
