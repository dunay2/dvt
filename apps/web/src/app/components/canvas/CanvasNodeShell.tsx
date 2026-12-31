/** Owned concern: render the React Flow node shell around a precomputed Canvas node body. */
import {
  useRef,
  type MutableRefObject,
  type DragEventHandler,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';

import { ContextMenu, ContextMenuTrigger } from '../ui/context-menu';
import { cn } from '../ui/utils';
import { CanvasNodeContextMenuView } from './CanvasNodeContextMenuView';
import { CanvasNodeMenuContext } from './CanvasNodeMenuTrigger';
import {
  CanvasNodePortHandle,
  type CanvasNodePortCompatibilityView,
  type CanvasNodePortHandleKind,
  type CanvasNodePortTone,
} from './CanvasNodePortHandle';
import type {
  CanvasNodeContextMenuActionId,
  CanvasNodeContextMenuModel,
} from './canvasNodeContextMenuModel';
import { isCanvasElement } from './canvasNodeInteractionBoundary';
import { useCanvasNodeActivation } from './useCanvasNodeActivation';
import styles from './CanvasNodeShell.module.css';

type CanvasNodeShellProps = Readonly<{
  children: ReactNode;
  dataAction?: ReactNode;
  reserveDataAction?: boolean;
  selected?: boolean;
  contextMenuModel: CanvasNodeContextMenuModel;
  shouldShowSourceHandle: boolean;
  shouldShowTargetHandle: boolean;
  sourceHandleTone?: CanvasNodePortTone;
  targetHandleTone?: CanvasNodePortTone;
  sourcePortLabel?: string;
  targetPortLabel?: string;
  sourcePortCompatibility?: CanvasNodePortCompatibilityView;
  targetPortCompatibility?: CanvasNodePortCompatibilityView;
  onContextMenuAction: (actionId: CanvasNodeContextMenuActionId) => void;
  onSelectNode?: () => void;
  onOpenNode?: () => void;
  onDragOver?: DragEventHandler<HTMLDivElement>;
  onDrop?: DragEventHandler<HTMLDivElement>;
}>;

function handleContextMenu(
  event: ReactMouseEvent<HTMLDivElement>,
  opener: MutableRefObject<HTMLElement | null>
): void {
  if (!isCanvasElement(event.target)) return;
  if (event.target.closest('[data-canvas-context-menu-owner="column"]')) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  const shell = event.currentTarget;
  const target = event.target.closest<HTMLElement>('[tabindex="0"]');
  opener.current = target && shell.contains(target) ? target : shell;
  const { activeElement, body } = shell.ownerDocument;
  if (activeElement !== body && activeElement !== shell) return;
  // The menu restores its opener. A source title is a distinct keyboard target.
  opener.current.focus({ preventScroll: true });
}

export function CanvasNodeShell({
  children,
  dataAction,
  reserveDataAction,
  selected,
  contextMenuModel,
  shouldShowSourceHandle,
  shouldShowTargetHandle,
  sourceHandleTone = 'control',
  targetHandleTone = 'control',
  sourcePortLabel,
  targetPortLabel,
  sourcePortCompatibility,
  targetPortCompatibility,
  onContextMenuAction,
  onSelectNode,
  onOpenNode,
  onDragOver,
  onDrop,
}: CanvasNodeShellProps): JSX.Element {
  const { activation, onClick, onDoubleClick } = useCanvasNodeActivation(onSelectNode, onOpenNode);
  const shell = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          ref={shell}
          data-slot="canvas-node-shell"
          data-selected={selected}
          data-canvas-node-activation={activation}
          tabIndex={activation == null ? undefined : 0}
          role="group"
          aria-label={contextMenuModel.target.nodeName}
          aria-keyshortcuts={activation == null ? undefined : 'Enter'}
          className={cn(styles.root, 'relative group/canvas-node')}
          onClick={onClick}
          onDoubleClick={onDoubleClick}
          onContextMenu={(event) => handleContextMenu(event, opener)}
          onDragOver={onDragOver}
          onDrop={onDrop}
        >
          <div className="relative">
            {shouldShowTargetHandle && (
              <CanvasNodePortHandle
                nodeId={contextMenuModel.target.nodeId}
                id={'target' satisfies CanvasNodePortHandleKind}
                kind="target"
                tone={targetHandleTone}
                label={targetPortLabel}
                compatibility={targetPortCompatibility}
              />
            )}

            <CanvasNodeMenuContext.Provider value={contextMenuModel}>
              {children}
            </CanvasNodeMenuContext.Provider>

            {shouldShowSourceHandle && (
              <CanvasNodePortHandle
                nodeId={contextMenuModel.target.nodeId}
                id={'source' satisfies CanvasNodePortHandleKind}
                kind="source"
                tone={sourceHandleTone}
                label={sourcePortLabel}
                compatibility={sourcePortCompatibility}
              />
            )}
          </div>
          {(reserveDataAction || dataAction != null) && (
            <div className={styles.dataActionRow} data-slot="canvas-node-action-row">
              {dataAction}
            </div>
          )}
        </div>
      </ContextMenuTrigger>

      <CanvasNodeContextMenuView
        model={contextMenuModel}
        onAction={onContextMenuAction}
        shell={shell}
        opener={opener}
      />
    </ContextMenu>
  );
}
