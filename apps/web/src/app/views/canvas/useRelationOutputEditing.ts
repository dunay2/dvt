/** Keep the output form's optimistic order and pending names local to one relation. */
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import { useEffect, useRef, useState } from 'react';
import { useInspectorListReorder } from '../../components/inspector/useInspectorListReorder';
import type { PresentedSlot } from './canvasWindowAlias';
import { useCanvasOutputPresentation } from './canvasOperationInspectorPresentation';
import { changeSelectedRelationOutputs } from './canvasSelectedRelationOutputs';
import { useRelationCommand } from './useRelationCommand';
import { useRelationOutputs } from './useRelationOutputs';
import {
  movePublishedSlot,
  outputColumns,
  renameError,
  setSlotInclusion,
} from './relationOutputEditing';

export type RelationEditingProps = Readonly<{
  relationId: string;
  disabled: boolean;
  onChange: (document: SubstraitDocument) => void | boolean;
  onPendingChange?: (pending: boolean) => void;
}>;
type Columns = ReturnType<typeof outputColumns>;

function useDraftNames(
  selected: readonly PresentedSlot[],
  listener: RelationEditingProps['onPendingChange']
) {
  const [names, setNames] = useState<Readonly<Record<string, string>>>({});
  const callback = useRef(listener);
  callback.current = listener;
  function read(field: PresentedSlot) {
    return field.output == null ? field.name : (names[field.output.fieldId] ?? field.name);
  }
  const pending = selected.some((field) => read(field) !== field.name);
  useEffect(() => {
    callback.current?.(pending);
    return () => callback.current?.(false);
  }, [pending]);
  const change = (key: string, name: string) =>
    setNames((previous) => ({ ...previous, [key]: name }));
  return { read, change };
}

type Update = (next: Columns['outputs'], order?: readonly number[]) => void;
function useColumnReorder(columns: Columns, enabled: boolean, update: Update) {
  const { ids, outputs, rows } = columns;
  return useInspectorListReorder({
    orderedIds: ids,
    visibleIds: ids,
    enabled,
    onMove: (moved, target, position) => {
      const source = outputs[ids.indexOf(moved)];
      const destination = outputs[ids.indexOf(target)];
      if (!source || !destination) return;
      const next = movePublishedSlot(outputs, source.slot, destination.slot, position);
      if (!next) return;
      const hidden = rows.filter((field) => field.output == null);
      update(
        next,
        [...next, ...hidden].map((field) => field.slot)
      );
    },
  });
}

function columnChanges(columns: Columns, update: Update) {
  const { outputs, rows } = columns;
  function include({ slot, name }: PresentedSlot, included: boolean) {
    const order = rows.map((row) => row.slot);
    update(setSlotInclusion(outputs, { slot, alias: name }, included, order), order);
  }
  function rename({ slot, name }: PresentedSlot, alias: string) {
    if (alias === name || renameError(outputs, slot, alias)) return;
    update(outputs.map((field) => (field.slot === slot ? { ...field, alias } : field)));
  }
  return { include, rename };
}

function slotsFor(model: ReturnType<typeof useRelationOutputs>) {
  return model?.slots ?? [];
}
function canEditOutput(
  editing: boolean,
  disabled: boolean,
  model: ReturnType<typeof useRelationOutputs>
) {
  return editing && !disabled && model != null && !model.physical;
}

function usePublishedColumns(props: RelationEditingProps) {
  const { relationId, disabled, onChange } = props;
  const { editing } = useCanvasOutputPresentation();
  const model = useRelationOutputs(relationId);
  const [order, setOrder] = useState<readonly number[] | null>(null);
  const command = useRelationCommand(relationId, onChange);
  const editable = canEditOutput(editing, disabled, model);
  const traceable = model?.current;
  const busy = command.state === 'busy';
  const enabled = editable && !busy;
  const columns = outputColumns(slotsFor(model), order);
  const update: Update = (next, optimistic) => {
    if (!enabled) return;
    if (optimistic) setOrder(optimistic);
    void command
      .execute((session, request) =>
        changeSelectedRelationOutputs(session, { ...request, outputs: next })
      )
      .then((accepted) => {
        if (!accepted && optimistic)
          setOrder((current) => (current === optimistic ? order : current));
      });
  };
  const reorder = useColumnReorder(columns, enabled, update);
  return {
    columns,
    editable,
    busy,
    traceable,
    ready: model != null,
    failed: command.state === 'error',
    reorder,
    ...columnChanges(columns, update),
  };
}

export function useRelationOutputEditing(props: RelationEditingProps) {
  const { editing, showExcluded, active } = useCanvasOutputPresentation();
  const control = usePublishedColumns(props);
  const { selected, rows, outputs } = control.columns;
  const names = useDraftNames(selected, props.onPendingChange);
  function row(field: PresentedSlot) {
    const key = field.output?.fieldId ?? field.key;
    const name = names.read(field);
    return {
      key,
      name,
      error: renameError(outputs, field.slot, name),
      onNameChange: (next: string) => names.change(key, next),
      onInclude: (included: boolean) => control.include(field, included),
      onRename: (alias: string) => control.rename(field, alias),
    } as const;
  }
  const draggable = (field: PresentedSlot) => control.editable && field.output != null;
  return {
    ...control,
    editing,
    active,
    traceable: !editing && control.traceable,
    row,
    draggable,
    visible: showExcluded ? rows : selected,
  };
}
