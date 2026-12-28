/** Owned concern: render the governed Canvas node operations menu presentation. */
import { Fragment, type RefObject } from 'react';
import styles from './CanvasNodeContextMenuView.module.css';

import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
} from '../ui/context-menu';
import type {
  CanvasNodeContextMenuActionId,
  CanvasNodeContextMenuModel,
} from './canvasNodeContextMenuModel';

export type CanvasNodeContextMenuViewProps = Readonly<{
  shell?: RefObject<HTMLDivElement>;
  model: CanvasNodeContextMenuModel;
  onAction: (actionId: CanvasNodeContextMenuActionId) => void;
}>;

function selectAction(
  { shell, model, onAction }: CanvasNodeContextMenuViewProps,
  id: CanvasNodeContextMenuActionId
): void {
  const graph = shell?.current?.closest('.react-flow');
  onAction(id);
  if (id !== 'open-properties' || !graph) return;
  // The inspector can replace the opener in the same commit that removes the menu.
  window.requestAnimationFrame(() => {
    if (graph.ownerDocument.activeElement !== graph.ownerDocument.body) return;
    const card = Array.from(graph.querySelectorAll<HTMLElement>('.react-flow__node')).find(
      (node) => node.dataset.id === model.target.nodeId
    );
    card
      ?.querySelector<HTMLElement>('[data-slot="canvas-node-shell"]')
      ?.focus({ preventScroll: true });
  });
}

export function CanvasNodeContextMenuView({
  shell,
  model,
  onAction,
}: CanvasNodeContextMenuViewProps): JSX.Element {
  return (
    <ContextMenuContent data-slot="canvas-node-context-menu" className={styles.menu}>
      <ContextMenuLabel className={styles.identity}>{model.target.nodeName}</ContextMenuLabel>
      {model.actionGroups.map((group, groupIndex) => (
        <Fragment key={group.id}>
          <ContextMenuSeparator />
          {groupIndex > 0 ? <ContextMenuLabel>{group.label}</ContextMenuLabel> : null}
          {group.actions.map((action) => (
            <ContextMenuItem
              key={action.id}
              data-slot="canvas-node-context-menu-item"
              variant={action.destructive ? 'destructive' : undefined}
              disabled={action.disabled}
              title={action.disabledReason}
              onSelect={() => selectAction({ shell, model, onAction }, action.id)}
            >
              {action.label}
            </ContextMenuItem>
          ))}
        </Fragment>
      ))}
    </ContextMenuContent>
  );
}
