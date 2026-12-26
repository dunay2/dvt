/** Owned concern: project and persist Source Inspector list order without changing graph truth. */
import { useCallback, useEffect, useMemo } from 'react';

import { useCanvasInteractionStore } from '../../stores/canvasInteractionStore';
import type { CanvasInspectorListId } from '../../stores/canvasInteractionStore';

export function reconcileCanvasInspectorListOrder(
  persistedOrder: unknown,
  canonicalIds: readonly string[]
): string[] {
  if (!Array.isArray(persistedOrder)) return [...canonicalIds];
  const remaining = new Set(canonicalIds);
  const retained = persistedOrder.filter((id): id is string => {
    if (typeof id !== 'string') return false;
    return remaining.delete(id);
  });
  return [...retained, ...canonicalIds.filter((id) => remaining.has(id))];
}

export function reorderCanvasInspectorList(
  orderedIds: readonly string[],
  movedId: string,
  targetId: string,
  placement: 'before' | 'after'
): string[] {
  if (movedId === targetId || !orderedIds.includes(movedId) || !orderedIds.includes(targetId)) {
    return [...orderedIds];
  }

  const next = orderedIds.filter((id) => id !== movedId);
  const targetIndex = next.indexOf(targetId);
  next.splice(placement === 'after' ? targetIndex + 1 : targetIndex, 0, movedId);
  return next;
}

function useOrderWriter(
  workspaceKey: string | null,
  nodeId: string,
  listId: CanvasInspectorListId
) {
  const hasHydrated = useCanvasInteractionStore((state) => state._hasHydrated);
  const write = useCanvasInteractionStore((state) => state.setCanvasInspectorListOrder);
  const canPersist = hasHydrated && workspaceKey != null;
  const persist = useCallback(
    (orderedIds: string[]) => {
      if (!canPersist || workspaceKey == null) return;
      write({ workspaceKey, nodeId, listId, orderedIds });
    },
    [canPersist, workspaceKey, nodeId, listId, write]
  );
  return { canPersist, persist };
}

export function useCanvasInspectorListOrder(args: {
  workspaceLayoutKey: string | null;
  nodeId: string;
  listId: CanvasInspectorListId;
  canonicalIds: readonly string[];
}) {
  const persistedOrder = useCanvasInteractionStore((state) =>
    args.workspaceLayoutKey == null
      ? undefined
      : state.canvasLayouts[args.workspaceLayoutKey]?.inspectorListOrdersByNode?.[args.nodeId]?.[
          args.listId
        ]
  );
  const { canPersist, persist } = useOrderWriter(args.workspaceLayoutKey, args.nodeId, args.listId);
  const orderedIds = useMemo(
    () => reconcileCanvasInspectorListOrder(persistedOrder, args.canonicalIds),
    [args.canonicalIds, persistedOrder]
  );

  useEffect(() => {
    if (Array.isArray(persistedOrder)) persist(orderedIds);
  }, [orderedIds, persistedOrder, persist]);

  const move = useCallback(
    (movedId: string, targetId: string, placement: 'before' | 'after') => {
      if (!canPersist) return;
      persist(reorderCanvasInspectorList(orderedIds, movedId, targetId, placement));
    },
    [canPersist, orderedIds, persist]
  );

  return {
    orderedIds,
    canPersist,
    move,
  };
}
