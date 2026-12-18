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
  for (const element of surface.ownerDocument.elementsFromPoint(x, y)) {
    if (!(element instanceof SVGElement) || !surface.contains(element)) continue;
    const { insertProducer, insertConsumer, port } = element.dataset;
    if (insertProducer != null) {
      return {
        producer: insertProducer,
        consumer: insertConsumer ?? null,
        port: Number(port ?? 0),
      };
    }
  }
  return null;
}
