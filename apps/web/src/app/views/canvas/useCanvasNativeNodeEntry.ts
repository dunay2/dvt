/**
 * Owned concern: retain native card entry when inspection covers the second target.
 * @baseline ADR-0069: one scoped adapter delegates to the existing Model-open owner.
 * @decision Retain the originating second press while layout retargets later native events.
 * @consequence Keep a native gesture scoped to its card during an inspector resize.
 * @version 1.1.0
 */
import { useRef, type HTMLAttributes, type MouseEvent } from 'react';
import {
  consumeCanvasNodeInteraction,
  isCanvasElement,
  isCanvasNodeEmbeddedControlTarget,
} from '../../components/canvas/canvasNodeInteractionBoundary';

import { secondPressTarget, type CardPress } from '../../components/canvas/canvasActivationGesture';

export type CanvasNativeNodeEntryCapture = Pick<
  HTMLAttributes<HTMLDivElement>,
  | 'onMouseDownCapture'
  | 'onClickCapture'
  | 'onClick'
  | 'onDoubleClickCapture'
  | 'onKeyDownCapture'
  | 'onContextMenuCapture'
  | 'onDragStartCapture'
>;

type EntryEvent = MouseEvent<HTMLDivElement>;
type Origin = CardPress & {
  canvasId: string;
  nodeId: string;
  open: boolean;
  stage: 'pressed' | 'clicked' | 'second-press';
};

const modifierKeys = ['ctrlKey', 'metaKey', 'shiftKey', 'altKey'] as const;

function isPrimaryPress(event: EntryEvent): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  return !modifierKeys.some((key) => event[key]);
}

function cardShell(target: EventTarget): Element | null {
  if (!isCanvasElement(target) || isCanvasNodeEmbeddedControlTarget(target)) return null;
  return target.closest('[data-slot="canvas-node-shell"]');
}

function readOrigin(canvasId: string | null, event: EntryEvent): Origin | null {
  const shell = cardShell(event.target);
  if (canvasId == null || shell == null) return null;
  const activation = shell.getAttribute('data-canvas-node-activation');
  if (activation !== 'open' && activation !== 'inspect') return null;
  const nodeId = shell.closest('.react-flow__node')?.getAttribute('data-id');
  const press = { x: event.clientX, y: event.clientY, rect: shell.getBoundingClientRect() };
  return nodeId
    ? { canvasId, shell, nodeId, press, open: activation === 'open', stage: 'pressed' }
    : null;
}

export function useCanvasNativeNodeEntry(
  canvasId: string | null,
  openModel?: (nodeId: string) => void
): CanvasNativeNodeEntryCapture {
  const origin = useRef<Origin | null>(null);
  const clear = (): void => {
    origin.current = null;
  };
  const currentOrigin = (): Origin | null => {
    const first = origin.current;
    return first?.canvasId === canvasId ? first : null;
  };
  const displacedEntry = (event: EntryEvent): Origin | null => {
    const first = currentOrigin();
    if (first?.stage !== 'second-press') return null;
    return secondPressTarget(first, event) === 'displaced' ? first : null;
  };
  const retainSecondPress = (event: EntryEvent): void => {
    const first = currentOrigin();
    if (!first || first.stage === 'pressed') return clear();
    const target = secondPressTarget(first, event);
    if (!target) return clear();
    first.stage = 'second-press';
    if (target === 'displaced') consumeCanvasNodeInteraction(event);
  };

  return {
    onMouseDownCapture: (event) => {
      if (!isPrimaryPress(event)) return clear();
      if (event.detail === 2) return retainSecondPress(event);
      origin.current = event.detail === 1 ? readOrigin(canvasId, event) : null;
    },
    onClickCapture: (event) => {
      if (event.defaultPrevented) return clear();
      if (event.detail === 2 && displacedEntry(event)) consumeCanvasNodeInteraction(event);
    },
    onClick: (event) => {
      if (event.detail !== 1 || event.defaultPrevented) return;
      const first = currentOrigin();
      if (first?.stage !== 'pressed' || !isCanvasElement(event.target)) return;
      if (first.shell.contains(event.target)) first.stage = 'clicked';
    },
    onDoubleClickCapture: (event) => {
      const first = isPrimaryPress(event) && event.detail === 2 ? displacedEntry(event) : null;
      clear();
      if (!first) return;
      consumeCanvasNodeInteraction(event);
      if (first.open) openModel?.(first.nodeId);
    },
    onKeyDownCapture: clear,
    onContextMenuCapture: clear,
    onDragStartCapture: clear,
  };
}
