/** Scope connection gestures to one workbench, including split views. */
import { createContext } from 'react';
import type { CanvasConnection } from './canvasEdgeInsertion';

export const CanvasConnectionIntent = createContext<
  ((edge: CanvasConnection, held?: string) => boolean) | null
>(null);

export function readConnectionDrop(
  surface: HTMLElement,
  x: number,
  y: number
): CanvasConnection | null {
  const path = surface.ownerDocument
    .elementsFromPoint(x, y)
    .find((element) => surface.contains(element) && element.hasAttribute('data-insert-producer'));
  if (!path) return null;
  return {
    producer: path.getAttribute('data-insert-producer')!,
    consumer: path.getAttribute('data-insert-consumer'),
    port: Number(path.getAttribute('data-port') ?? 0),
  };
}
