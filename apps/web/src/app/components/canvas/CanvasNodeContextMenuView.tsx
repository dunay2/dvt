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
  opener?: RefObject<HTMLElement | null>;
  model: CanvasNodeContextMenuModel;
  onAction: (actionId: CanvasNodeContextMenuActionId) => void;
}>;

function selectAction(
  { shell, opener, model, onAction }: CanvasNodeContextMenuViewProps,
  id: CanvasNodeContextMenuActionId
): void {
  const graph = shell?.current?.closest('.react-flow');
  const sourceTitle = opener?.current?.dataset.slot === 'graph-node-source-identity-trigger';
  onAction(id);
  if (id !== 'open-properties' || !graph) return;
  // The inspector can replace the opener in the same commit that removes the menu.
  window.requestAnimationFrame(() => restoreMenuFocus(graph, model.target.nodeId, sourceTitle));
}

function restoreMenuFocus(graph: Element, nodeId: string, sourceTitle: boolean): void {
  const { activeElement, body } = graph.ownerDocument;
  const card = Array.from(graph.querySelectorAll<HTMLElement>('.react-flow__node')).find(
    (node) => node.dataset.id === nodeId
  );
  const shell = card?.querySelector<HTMLElement>('[data-slot="canvas-node-shell"]');
  if (activeElement !== body && activeElement !== shell) return;
  const title = sourceTitle
    ? shell?.querySelector<HTMLElement>('[data-slot="graph-node-source-identity-trigger"]')
    : null;
  (title ?? shell)?.focus({ preventScroll: true });
}

export function CanvasNodeContextMenuView({
  shell,
  opener,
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
              onSelect={() => selectAction({ shell, opener, model, onAction }, action.id)}
            >
              {action.label}
            </ContextMenuItem>
          ))}
        </Fragment>
      ))}
    </ContextMenuContent>
  );
}
