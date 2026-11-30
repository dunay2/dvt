/** Owned concern: compose one interactive graph-node column row. */
import {
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type KeyboardEvent,
  type ReactElement,
} from 'react';

import { CanvasNodePortHandle } from '../../components/canvas/CanvasNodePortHandle';
import { graphColumnInspectionProps, type GraphNodeColumnInspect } from './graphColumnInspection';
import type {
  GraphNodeColumn,
  GraphNodeColumnOutputToggleIdentity,
  GraphNodeColumnPortDirection,
  GraphNodeColumnPortIdentity,
  GraphNodeColumnReorderIdentity,
  GraphNodeColumnSectionProps,
} from './graphNodeColumnContracts';
import { GraphNodeColumnDropCompositionFlow } from './GraphNodeColumnDropCompositionFlow';
import { GraphNodeColumnActions } from './GraphNodeColumnActions';
import {
  GraphNodeColumnPiece,
  GraphNodeColumnTooltip,
  type GraphNodeColumnCopy,
} from './GraphNodeColumnPiece';
import { graphNodeColumnClasses } from './graphColumnVisualTokens';
import type { GraphNodeColumnReorderController } from './useGraphNodeColumnReorder';

type GraphNodeColumnRowProps = {
  onColumnInspect?: GraphNodeColumnInspect;
  column: GraphNodeColumn;
  nodeId?: string;
  portDirections: readonly GraphNodeColumnPortDirection[];
  activeColumnHandleId?: string | null;
  copy: GraphNodeColumnCopy;
  view?: GraphNodeColumnSectionProps['view'];
  showSourceName?: boolean;
  reorder: GraphNodeColumnReorderController;
  unavailableAliases: readonly string[];
  structuredAppendCandidates: readonly GraphNodeColumn[];
  compositionRequest?: Readonly<{
    sourceColumn: GraphNodeColumn;
    targetColumn: GraphNodeColumn;
  }>;
  onCompositionDismiss?: () => void;
  focusRequested?: boolean;
  onFocusFulfilled?: () => void;
  onFunctionApplied?: (createdFieldId: string) => void;
  onCreateAlias?: () => void;
  onColumnPortActivate?: (identity: GraphNodeColumnPortIdentity) => void;
  onStructuredFieldApply?: GraphNodeColumnSectionProps['onStructuredFieldApply'];
  onColumnOutputToggle?: (identity: GraphNodeColumnOutputToggleIdentity) => void;
  onColumnReorder?: (identity: GraphNodeColumnReorderIdentity) => void;
};

function columnPort(
  props: GraphNodeColumnRowProps,
  direction: GraphNodeColumnPortDirection
): ReactElement | null {
  const { column, nodeId, copy } = props;
  if (nodeId == null || !props.portDirections.includes(direction)) return null;
  const source = direction === 'source';
  const id = source ? column.sourceHandleId : column.targetHandleId;
  if (id == null) return null;
  const label = source ? copy.sourceColumnPortLabelTemplate : copy.targetColumnPortLabelTemplate;
  return (
    <CanvasNodePortHandle
      nodeId={nodeId}
      kind={direction}
      id={id}
      tone={source ? 'source' : 'model'}
      variant="column"
      active={props.activeColumnHandleId === id}
      label={label.replace('{column}', column.name)}
      onActivate={() =>
        props.onColumnPortActivate?.({ direction, nodeId, columnId: column.id ?? column.name })
      }
    />
  );
}

function toggleColumnOutput({
  column,
  nodeId,
  reorder,
  onColumnOutputToggle,
}: GraphNodeColumnRowProps): void {
  if (nodeId == null) return;
  const columnId = column.id ?? column.name;
  const enable = column.output === false;
  onColumnOutputToggle?.({
    nodeId,
    columnId,
    columnType: column.type,
    output: enable,
    ...(column.source == null ? {} : { source: column.source }),
    ...(enable ? { placement: reorder.resolveActivationPlacement(columnId) } : {}),
  });
}

function isContextMenuShortcut(event: KeyboardEvent): boolean {
  if (event.key === 'ContextMenu') return true;
  return event.shiftKey && event.key === 'F10';
}

function useColumnPieceProps(
  props: GraphNodeColumnRowProps
): ComponentPropsWithRef<typeof GraphNodeColumnPiece> {
  const pieceRef = useRef<HTMLDivElement>(null);
  const { column, nodeId, copy, reorder } = props;
  const inspectionProps = graphColumnInspectionProps(
    column,
    nodeId,
    props.onColumnInspect,
    pieceRef
  );
  useEffect(() => {
    if (!props.focusRequested) return;
    pieceRef.current?.focus();
    props.onFocusFulfilled?.();
  }, [props.focusRequested, props.onFocusFulfilled]);
  return {
    ...inspectionProps,
    ref: pieceRef,
    column,
    isOutput: column.output !== false,
    canReorder: reorder.canReorder(column),
    outputToggleDisabled:
      column.outputToggleDisabled === true || nodeId == null || props.onColumnOutputToggle == null,
    copy,
    view: props.view,
    showSourceName: props.showSourceName,
    nodeId,
    onNestedColumnReorder: props.onColumnReorder,
    onDragStart: (event) => reorder.startDrag(column, event),
    onDragEnd: reorder.endDrag,
    onOutputToggle: () => toggleColumnOutput(props),
  };
}

export function GraphNodeColumnRow(props: GraphNodeColumnRowProps): ReactElement {
  const { column, nodeId, copy, reorder } = props;
  const pieceProps = useColumnPieceProps(props);
  const [keyboardFunctionMenuOpen, setKeyboardFunctionMenuOpen] = useState(false);
  return (
    <div
      data-slot="graph-node-column-row"
      data-drop-placement={reorder.dropPlacement(column)}
      className={graphNodeColumnClasses.row}
      onDragOver={(event) => reorder.dragOver(column, event)}
      onDragLeave={reorder.dragLeave}
      onDrop={(event) => reorder.drop(column, event)}
      onKeyDown={(event) => {
        if (reorder.composeWithKeyboard(column, event)) return;
        if (reorder.moveWithKeyboard(column, event)) return;
        if (nodeId == null) return;
        if (isContextMenuShortcut(event)) {
          event.preventDefault();
          event.stopPropagation();
          setKeyboardFunctionMenuOpen(true);
        }
      }}
    >
      {columnPort(props, 'target')}
      <GraphNodeColumnActions
        column={column}
        nodeId={nodeId}
        copy={copy}
        piece={<GraphNodeColumnPiece {...pieceProps} />}
        tooltip={<GraphNodeColumnTooltip type={column.type} />}
        appendCandidates={props.structuredAppendCandidates}
        keyboardOpen={keyboardFunctionMenuOpen}
        onKeyboardOpenChange={setKeyboardFunctionMenuOpen}
        onCreateAlias={props.onCreateAlias}
        onStructuredFieldApply={props.onStructuredFieldApply}
        onColumnOutputToggle={props.onColumnOutputToggle}
      />
      {nodeId == null ? null : (
        <GraphNodeColumnDropCompositionFlow
          nodeId={nodeId}
          request={props.compositionRequest}
          unavailableNames={props.unavailableAliases}
          onDismiss={() => props.onCompositionDismiss?.()}
          onFunctionApplied={props.onFunctionApplied}
          onStructuredFieldApply={props.onStructuredFieldApply}
        />
      )}
      {columnPort(props, 'source')}
    </div>
  );
}
