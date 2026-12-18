/** Share one contextual menu between a card's header and its secondary click. */
import { createContext, useContext, type MouseEvent, type ReactNode } from 'react';
import type { CanvasNodeContextMenuModel } from './canvasNodeContextMenuModel';
import { Ellipsis } from 'lucide-react';
import { canvasNodeEmbeddedControlProps } from './canvasNodeInteractionBoundary';

export const CanvasNodeHeaderAction = createContext<
  ((id: string, className: string) => ReactNode) | null
>(null);

export const CanvasNodeMenuContext = createContext<CanvasNodeContextMenuModel | null>(null);

export function useCanvasNodeMenuAvailable(): boolean {
  const menu = useContext(CanvasNodeMenuContext);
  return menu != null && menu.actionGroups.length > 0;
}

export function useCanvasNodeHeaderAction(className: string) {
  const id = useContext(CanvasNodeMenuContext)?.target.nodeId;
  const action = useContext(CanvasNodeHeaderAction);
  return id ? action?.(id, className) : null;
}

function openCardMenu(event: MouseEvent<HTMLButtonElement>): void {
  event.stopPropagation();
  const trigger = event.currentTarget;
  trigger.focus({ preventScroll: true });
  const { left, bottom } = trigger.getBoundingClientRect();
  trigger.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      button: 2,
      clientX: left,
      clientY: bottom,
    })
  );
}

export function CanvasNodeMenuTrigger({
  label,
  className,
}: Readonly<{ label: string; className?: string }>) {
  if (!useCanvasNodeMenuAvailable()) return null;
  return (
    <button
      type="button"
      {...canvasNodeEmbeddedControlProps}
      data-slot="canvas-node-menu-trigger"
      aria-haspopup="menu"
      aria-label={label}
      title={label}
      className={className}
      onClick={openCardMenu}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <Ellipsis size={16} aria-hidden="true" />
    </button>
  );
}
