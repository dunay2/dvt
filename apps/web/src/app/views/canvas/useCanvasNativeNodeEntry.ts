/**
 * Owned concern: retain native card entry when inspection covers the second target.
 * @baseline ADR-0069: one scoped adapter delegates to the existing Model-open owner.
 * @decision Retain the originating second press while layout retargets later native events.
 * @consequence Only the inspector can receive a redirected entry; excluded origins remain rejected.
 * @version 1.0.1
 */
import { useRef, type HTMLAttributes, type MouseEvent } from 'react';
import {
  consumeCanvasNodeInteraction,
  isCanvasElement,
  isCanvasNodeEmbeddedControlTarget,
} from '../../components/canvas/canvasNodeInteractionBoundary';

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
type Origin = {
  canvasId: string;
  shell: Element;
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

function readOrigin(canvasId: string | null, target: EventTarget): Origin | null {
  const shell = cardShell(target);
  if (canvasId == null || shell == null) return null;
  const activation = shell.getAttribute('data-canvas-node-activation');
  if (activation !== 'open' && activation !== 'inspect') return null;
  const nodeId = shell.closest('.react-flow__node')?.getAttribute('data-id');
  return nodeId ? { canvasId, shell, nodeId, open: activation === 'open', stage: 'pressed' } : null;
}

function isVisibleCard(shell: Element, boundary: Element): boolean {
  if (!shell.isConnected || !boundary.contains(shell)) return false;
  return shell.closest('[hidden], [inert], [aria-hidden="true"]') == null;
}

function secondPressTarget(origin: Origin, event: EntryEvent): 'card' | 'inspector' | null {
  if (!isVisibleCard(origin.shell, event.currentTarget) || !isCanvasElement(event.target))
    return null;
  if (event.target.closest('[data-slot="canvas-node-workbench-overlay"]')) return 'inspector';
  if (isCanvasNodeEmbeddedControlTarget(event.target)) return null;
  return origin.shell.contains(event.target) ? 'card' : null;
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
  const inspectorEntry = (event: EntryEvent): Origin | null => {
    const first = currentOrigin();
    if (first?.stage !== 'second-press') return null;
    return secondPressTarget(first, event) === 'inspector' ? first : null;
  };
  const retainSecondPress = (event: EntryEvent): void => {
    const first = currentOrigin();
    if (!first || first.stage === 'pressed') return clear();
    const target = secondPressTarget(first, event);
    if (!target) return clear();
    first.stage = 'second-press';
    if (target === 'inspector') consumeCanvasNodeInteraction(event);
  };

  return {
    onMouseDownCapture: (event) => {
      if (!isPrimaryPress(event)) return clear();
      if (event.detail === 2) return retainSecondPress(event);
      origin.current = event.detail === 1 ? readOrigin(canvasId, event.target) : null;
    },
    onClickCapture: (event) => {
      if (event.defaultPrevented) return clear();
      if (event.detail === 2 && inspectorEntry(event)) consumeCanvasNodeInteraction(event);
    },
    onClick: (event) => {
      if (event.detail !== 1 || event.defaultPrevented) return;
      const first = currentOrigin();
      if (first?.stage !== 'pressed' || !isCanvasElement(event.target)) return;
      if (first.shell.contains(event.target)) first.stage = 'clicked';
    },
    onDoubleClickCapture: (event) => {
      const first = isPrimaryPress(event) && event.detail === 2 ? inspectorEntry(event) : null;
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
