/** Owned concern: stage the visible order of active and inactive graph-node fields. */
import { useMemo, useState } from 'react';

import { reorderCanvasIds } from '../../components/canvas/reorderCanvasIds';

type OrderableColumn = Readonly<{
  id?: string;
  name: string;
  output?: boolean;
}>;

export type ActiveColumnPlacement = Readonly<{
  targetColumnId: string;
  placement: 'before' | 'after';
}>;

function columnOrderKey(column: OrderableColumn): string {
  return column.id ?? column.name;
}

function columnCommandId(column: OrderableColumn): string {
  return column.id ?? column.name;
}

function resolveActivePlacement(
  orderedIds: readonly string[],
  movedId: string,
  columnsById: ReadonlyMap<string, OrderableColumn>
): ActiveColumnPlacement | undefined {
  const movedIndex = orderedIds.indexOf(movedId);
  if (movedIndex < 0) return undefined;
  const nextActiveKey = orderedIds
    .slice(movedIndex + 1)
    .find((id) => columnsById.get(id)?.output !== false);
  if (nextActiveKey != null) {
    return {
      targetColumnId: columnCommandId(columnsById.get(nextActiveKey)!),
      placement: 'before',
    };
  }
  const previousActiveKey = orderedIds
    .slice(0, movedIndex)
    .reverse()
    .find((id) => columnsById.get(id)?.output !== false);
  return previousActiveKey == null
    ? undefined
    : {
        targetColumnId: columnCommandId(columnsById.get(previousActiveKey)!),
        placement: 'after',
      };
}

type ColumnOrder<TColumn extends OrderableColumn> = {
  columnsById: ReadonlyMap<string, TColumn>;
  orderedIds: string[];
  rowKeys: ReadonlyMap<string, number>;
  nextRowKey: number;
};

function replacementColumnId(
  existingId: string,
  previous: ReadonlyMap<string, OrderableColumn>,
  current: ReadonlyMap<string, OrderableColumn>,
  currentIds: readonly string[]
): string | undefined {
  const name = previous.get(existingId)?.name;
  if (name == null) return undefined;
  const previousMatches = [...previous.values()].filter((column) => column.name === name);
  if (previousMatches.length !== 1) return undefined;

  const matches = currentIds.filter((id) => !previous.has(id) && current.get(id)?.name === name);
  return matches.length === 1 ? matches[0] : undefined;
}

function reconcileColumnOrder<TColumn extends OrderableColumn>(
  order: ColumnOrder<TColumn>,
  columnsById: ReadonlyMap<string, TColumn>,
  currentIds: string[]
): ColumnOrder<TColumn> {
  const rowKeys = new Map<string, number>();
  const retained: string[] = [];
  let nextRowKey = order.nextRowKey;

  for (const id of order.orderedIds) {
    const currentId = columnsById.has(id)
      ? id
      : replacementColumnId(id, order.columnsById, columnsById, currentIds);
    if (currentId == null || rowKeys.has(currentId)) continue;
    retained.push(currentId);
    rowKeys.set(currentId, order.rowKeys.get(id)!);
  }

  const added = currentIds.filter((id) => !rowKeys.has(id));
  for (const id of added) rowKeys.set(id, nextRowKey++);
  const replaced = retained.length < order.orderedIds.length && added.length > 0;
  return {
    columnsById,
    orderedIds: replaced ? currentIds : [...retained, ...added],
    rowKeys,
    nextRowKey,
  };
}

export function useGraphNodeColumnOrder<TColumn extends OrderableColumn>(
  columns: readonly TColumn[]
) {
  const currentIds = columns.map(columnOrderKey);
  const columnsById = useMemo(
    () => new Map(columns.map((column) => [columnOrderKey(column), column] as const)),
    [columns]
  );
  const [order, setOrder] = useState<ColumnOrder<TColumn>>(() => ({
    columnsById,
    orderedIds: currentIds,
    rowKeys: new Map(currentIds.map((id, index) => [id, index])),
    nextRowKey: currentIds.length,
  }));

  // Reconcile before children commit so an identity change never remounts their controls.
  if (order.columnsById !== columnsById) {
    setOrder(reconcileColumnOrder(order, columnsById, currentIds));
  }

  const { orderedIds, rowKeys } = order;

  const orderedColumns = orderedIds.flatMap((id) => {
    const column = columnsById.get(id);
    return column == null ? [] : [column];
  });

  return {
    orderedColumns,
    orderedColumnIds: orderedIds,
    rowKey: (column: TColumn): number => rowKeys.get(columnOrderKey(column))!,
    moveColumn(
      movedId: string,
      targetId: string,
      placement: ActiveColumnPlacement['placement']
    ): ActiveColumnPlacement | undefined {
      const next = reorderCanvasIds(orderedIds, movedId, targetId, placement);
      setOrder((current) => ({ ...current, orderedIds: next }));
      if (columnsById.get(movedId)?.output === false) return undefined;
      return columnsById.get(targetId)?.output === false
        ? resolveActivePlacement(next, movedId, columnsById)
        : { targetColumnId: columnCommandId(columnsById.get(targetId)!), placement };
    },
    resolveActivationPlacement(id: string): ActiveColumnPlacement | undefined {
      return resolveActivePlacement(orderedIds, id, columnsById);
    },
  };
}
