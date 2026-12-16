/** Owned concern: coordinate graph-node column section interaction state. */
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useShallow } from 'zustand/react/shallow';
import { CanvasMeasuredColumnPorts } from '../../components/canvas/canvasMeasuredColumnPorts';
import type { GraphNodeColumn, GraphNodeColumnSectionProps } from './graphNodeColumnContracts';
import { useGraphNodeColumnReorder } from './useGraphNodeColumnReorder';

function useVisibleColumnHandles(
  columns: readonly GraphNodeColumn[],
  directions: GraphNodeColumnSectionProps['portDirections']
): readonly string[] {
  return useShallow((rows: readonly GraphNodeColumn[]) =>
    rows.flatMap((row) =>
      (directions ?? []).flatMap((direction) => {
        const id = direction === 'source' ? row.sourceHandleId : row.targetHandleId;
        return id == null ? [] : [id];
      })
    )
  )(columns);
}

function useMeasuredColumnLayout(
  props: GraphNodeColumnSectionProps,
  columns: readonly GraphNodeColumn[]
): void {
  const report = useContext(CanvasMeasuredColumnPorts);
  const directions = props.portDirections;
  const visibleHandles = useVisibleColumnHandles(columns, directions);
  const directionKey = directions?.join(':') ?? '';
  const { nodeId, onColumnLayoutChange } = props;
  const hadHandles = useRef(false);
  useLayoutEffect(() => {
    // React Flow measures the shell on mount. Only changed ports require another pass.
    const hasHandles = visibleHandles.length > 0;
    if (hasHandles || hadHandles.current) onColumnLayoutChange?.();
    hadHandles.current = hasHandles;
    if (nodeId != null) return report?.(nodeId, visibleHandles);
  }, [visibleHandles, directionKey, report, nodeId, onColumnLayoutChange]);
}

export function useGraphNodeColumnSectionState(props: GraphNodeColumnSectionProps) {
  const maxPreviewColumns = 5;
  const [columnsExpanded, setColumnsExpanded] = useState(props.expanded ?? false);
  const [showAllColumns, setShowAllColumns] = useState(false);
  const [pendingFocusFieldId, setPendingFocusFieldId] = useState<string | null>(null);
  const [compositionRequest, setCompositionRequest] = useState<Readonly<{
    sourceColumn: GraphNodeColumn;
    targetColumn: GraphNodeColumn;
  }> | null>(null);
  const columnReorder = useGraphNodeColumnReorder({
    columns: props.columns,
    nodeId: props.nodeId,
    onColumnReorder: props.onColumnReorder,
    onColumnComposeRequest:
      props.onStructuredFieldApply == null ? undefined : setCompositionRequest,
  });
  const visibleColumns = showAllColumns
    ? columnReorder.orderedColumns
    : columnReorder.orderedColumns.slice(0, maxPreviewColumns);
  const remainingColumnCount = Math.max(props.columns.length - maxPreviewColumns, 0);

  useMeasuredColumnLayout(props, columnsExpanded ? visibleColumns : []);

  useEffect(() => {
    if (props.expanded != null) setColumnsExpanded(props.expanded);
  }, [props.expanded]);

  return {
    columnsExpanded,
    showAllColumns,
    compositionRequest,
    pendingFocusFieldId,
    columnReorder,
    visibleColumns,
    remainingColumnCount,
    dismissComposition: () => setCompositionRequest(null),
    revealCreatedColumn: (fieldId: string) => {
      setShowAllColumns(true);
      setPendingFocusFieldId(fieldId);
    },
    fulfillCreatedColumnFocus: () => setPendingFocusFieldId(null),
    toggleAllColumns: () => setShowAllColumns((current) => !current),
    toggleDisclosure: () => {
      const next = !columnsExpanded;
      setColumnsExpanded(next);
      if (!next) setShowAllColumns(false);
      props.onDisclosureChange?.(next);
    },
  };
}
