/** Share the initial card position between the project Canvas and its saved draft. */
import type { CanvasPosition } from '../../types/canvasPositions';

export function initialCanvasNodePosition(index: number): CanvasPosition {
  return { x: (index % 3) * 250, y: Math.floor(index / 3) * 150 };
}
