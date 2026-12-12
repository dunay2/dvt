/** Owned concern: render the governed Canvas node operations menu presentation. */
import { Fragment } from 'react';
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
  model: CanvasNodeContextMenuModel;
  onAction: (actionId: CanvasNodeContextMenuActionId) => void;
}>;

export function CanvasNodeContextMenuView({
  model,
  onAction,
}: CanvasNodeContextMenuViewProps): JSX.Element {
  return (
    <ContextMenuContent
      data-slot="canvas-node-context-menu"
      className={styles.menu}
      onCloseAutoFocus={(event) => {
        const menu = event.target;
        if (!(menu instanceof Element)) return;
        const activeElement = menu.ownerDocument.activeElement;
        if (activeElement !== menu.ownerDocument.body && !menu.contains(activeElement))
          event.preventDefault();
      }}
    >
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
              onSelect={() => onAction(action.id)}
            >
              {action.label}
            </ContextMenuItem>
          ))}
        </Fragment>
      ))}
    </ContextMenuContent>
  );
}
