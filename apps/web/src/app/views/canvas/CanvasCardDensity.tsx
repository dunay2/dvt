/** Coordinate automatic zoom density and a manual disclosure for the active Canvas. */
import { ControlButton } from '@xyflow/react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useCanvasDisclosure } from './useCanvasDisclosure';
import { useState } from 'react';
import type { CanvasViewCopy } from './canvasCopy.types';

const overviewZoom = 0.7;

export function useCanvasCardDensity(canvasId: string | undefined, initialZoom = 1) {
  const [zoom, setZoom] = useState({ canvasId, value: initialZoom });
  if (zoom.canvasId !== canvasId) setZoom({ canvasId, value: initialZoom });
  const manual = useCanvasDisclosure(canvasId == null ? undefined : 'canvas:' + canvasId);
  const automatic = zoom.value < overviewZoom;
  const compact = manual.compact ?? automatic;
  return {
    compact,
    onZoom: (value: number) => setZoom({ canvasId, value }),
    toggle: () => manual.setCompact(compact === automatic ? !compact : null),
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
