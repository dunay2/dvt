/** Bind the canonical node menu and gestures to current command capabilities. */
import {
  buildCanvasNodeModelerActionModel,
  type CanvasNodeContextMenuActionId,
} from './canvasNodeContextMenuModel';
import type { DbtNodeData } from './DbtNodeComponent';

type MenuInput = {
  nodeId: string;
  data: DbtNodeData;
  rebind?: import('./sourceBindingContext').SourceBindingAction;
  selectedForExecution: boolean;
};

export function nodeMenu(
  { nodeId, data, rebind, selectedForExecution }: MenuInput,
  canMutateNodeCommands: boolean
) {
  return buildCanvasNodeModelerActionModel({
    target: { kind: 'node', nodeId, nodeName: data.name },
    selectedForExecution,
    canMutateGraph: canMutateNodeCommands,
    rebindLabel: rebind?.label,
    canRemovePlacement: data.canRemovePlacement === true,
    canInspectNode: typeof data.onInspectNode === 'function',
    canDuplicateNode: typeof data.onDuplicateNode === 'function',
    canToggleNodeSelection: typeof data.onToggleNodeSelection === 'function',
    canRemoveNode: typeof data.onRemoveNode === 'function',
    copy: data.contextMenuCopy,
  });
}

export function bindNodeActions(
  { nodeId, data, rebind, selectedForExecution }: MenuInput,
  canMutate: boolean
) {
  const toggle = () => data.onToggleNodeSelection?.(nodeId, !selectedForExecution);
  const handlers: Record<CanvasNodeContextMenuActionId, () => void> = {
    'open-properties': () => data.onInspectNode?.(nodeId, 'general'),
    'duplicate-node': () => data.onDuplicateNode?.(nodeId),
    'remove-node': () => data.onRemoveNode?.(nodeId),
    'rebind-source': () => {
      if (canMutate) rebind?.open();
    },
    'select-node-for-execution': toggle,
    'deselect-node-from-execution': toggle,
  };
  return (id: CanvasNodeContextMenuActionId) => handlers[id]();
}

export function nodeGestures(data: DbtNodeData, nodeId: string) {
  return {
    selectNode:
      typeof data.onSelectNode === 'function' || typeof data.onInspectNode === 'function'
        ? (): void => {
            data.onSelectNode?.(nodeId);
            data.onInspectNode?.(nodeId, 'general');
          }
        : undefined,
    openNode:
      typeof data.onOpenNode === 'function' ? (): void => data.onOpenNode?.(nodeId) : undefined,
  };
}
