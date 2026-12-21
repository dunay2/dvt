/**
 * Owned concern: decide which target owns a native second press on a Canvas card.
 * @baseline ADR-0069: admission uses document geometry, never application state.
 * @decision Require the originating surface, a stationary pointer and actual reflow
 * before intercepting a graph background or embedded control.
 * @consequence A fresh click remains a new interaction.
 */
import type { MouseEvent } from 'react';
import {
  isCanvasElement,
  isCanvasNodeEmbeddedControlTarget,
} from './canvasNodeInteractionBoundary';

export type CardPress = Readonly<{
  shell: Element;
  press: Readonly<{ x: number; y: number; rect: DOMRect }>;
}>;

const POINTER_TOLERANCE_PX = 4;

function isVisibleCard(shell: Element, boundary: Element): boolean {
  if (!shell.isConnected || !boundary.contains(shell)) return false;
  return shell.closest('[hidden], [inert], [aria-hidden="true"]') == null;
}

function displacedByInspection({ shell, press }: CardPress, target: Element): boolean {
  const sameSurface = target.closest('.react-flow');
  if (!sameSurface || sameSurface !== shell.closest('.react-flow')) return false;
  if (!shell.contains(target) && !target.matches('.react-flow__pane')) return false;
  const before = press.rect;
  if (!before.width || !before.height) return false;
  const after = shell.getBoundingClientRect();
  return Math.abs(before.x - after.x) > 1 || Math.abs(before.y - after.y) > 1;
}

export function secondPressTarget(
  origin: CardPress,
  event: MouseEvent<HTMLDivElement>
): 'card' | 'displaced' | null {
  if (!isVisibleCard(origin.shell, event.currentTarget) || !isCanvasElement(event.target))
    return null;
  const target = event.target;
  if (origin.shell.contains(target) && !isCanvasNodeEmbeddedControlTarget(target)) return 'card';
  if (
    Math.hypot(event.clientX - origin.press.x, event.clientY - origin.press.y) >
    POINTER_TOLERANCE_PX
  )
    return null;
  if (target.closest('[data-slot="canvas-node-workbench-overlay"]')) return 'displaced';
  return displacedByInspection(origin, target) ? 'displaced' : null;
}
