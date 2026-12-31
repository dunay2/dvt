/** Render published fields and their editing gestures for one relation. */
import type { ComponentProps } from 'react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { RelationOutputRow } from './RelationOutputRow';
import { useRelationOutputEditing, type RelationEditingProps } from './useRelationOutputEditing';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import { CanvasModelOutputLineage } from './CanvasModelOutputLineage';

type OutputProps = RelationEditingProps & Readonly<{ modelRoot?: CanvasRelationalTreeNode | null }>;

export function CanvasRelationOutputs(props: OutputProps) {
  return <RelationFields key={props.relationId} {...props} />;
}

function reorderGestures(
  reorder: ReturnType<typeof useRelationOutputEditing>['reorder'],
  key: string,
  enabled: boolean
): Pick<
  ComponentProps<typeof RelationOutputRow>,
  'onDragStart' | 'onDragOver' | 'onDragEnd' | 'onDragLeave' | 'onDrop' | 'onKeyDown'
> {
  return {
    onDragStart: (event) => {
      if (enabled) reorder.startDrag(key, event);
    },
    onDragOver: (event) => {
      if (enabled) reorder.dragOver(key, event);
    },
    onDragEnd: reorder.endDrag,
    onDragLeave: reorder.dragLeave,
    onDrop: (event) => {
      if (enabled) reorder.drop(key, event);
    },
    onKeyDown: (event) => {
      if (event.target === event.currentTarget) reorder.moveWithKeyboard(key, event);
    },
  };
}

function RelationFields(props: OutputProps) {
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasViewCopy(language);
  const editorCopy = resolveCanvasSemanticEditorCopy(language);
  const control = useRelationOutputEditing(props);
  const { reorder, editable, editing, active } = control;
  if (!control.ready) return null;
  return (
    <section className="space-y-2" data-slot="canvas-relation-outputs">
      {props.modelRoot && control.traceable && (
        <CanvasModelOutputLineage
          root={props.modelRoot}
          fields={control.columns.selected}
          active={active}
        />
      )}
      {control.visible.map((field) => {
        const { key, ...values } = control.row(field);
        const canReorder = control.draggable(field);
        return (
          <RelationOutputRow
            {...values}
            key={props.relationId + ':' + field.slot}
            orderingOnly={!editing}
            field={field}
            copy={copy}
            busy={control.busy}
            disabled={!editable}
            draggable={canReorder}
            dropPlacement={reorder.dropPlacement(key)}
            reorderLabel={editorCopy.reorderOutput}
            reorderHint={editorCopy.reorderOutputHint}
            inclusionLabel={
              field.output == null ? editorCopy.addOutputField : editorCopy.removeOutputField
            }
            {...reorderGestures(reorder, key, canReorder)}
          />
        );
      })}
      {control.failed && (
        <p role="alert" className="text-xs text-red-400">
          {copy.inspectorDvtRelationalUnavailable}
        </p>
      )}
    </section>
  );
}
