/** Inspect the explicit pair when a staged JOIN has no executable predicate. */
import { useId, useState } from 'react';
import { Button } from '../../components/ui/button';
import { CanvasPendingJoinFormula } from './CanvasPendingJoinFormula';
import type { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type { CanvasStagedJoinField } from './canvasStagedCompositionConfiguration';
import type { CanvasStagedJoinFormula } from './canvasStagedJoinFormula';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';
import { JoinPairFields } from './join-condition/JoinPairFields';
import { useJoinConditionCopy } from './join-condition/copy';
import styles from './CanvasStagedOperationInspector.module.css';

type FieldCopy = ReturnType<typeof resolveCanvasSemanticEditorCopy>['joinRecovery'];

function fieldLabel(field: CanvasStagedJoinField, copy: FieldCopy): string {
  return `${field.name} (${field.dataType ?? copy.unknownType})`;
}

function incompatiblePairMessage(
  left: CanvasStagedJoinField,
  right: CanvasStagedJoinField,
  copy: FieldCopy
): string {
  const labels = { left: fieldLabel(left, copy), right: fieldLabel(right, copy) };
  return copy.incompatiblePair.replace(
    /\{(left|right)\}/gu,
    (_match, side: keyof typeof labels) => labels[side]
  );
}

export function CanvasPendingJoinFieldPicker({
  fields,
  copy,
}: Readonly<{
  fields: readonly (readonly CanvasStagedJoinField[])[];
  copy: FieldCopy;
}>): JSX.Element {
  const { pairing } = useJoinConditionCopy();
  const entries = fields.flatMap((side, inputIndex) =>
    side.map((field) => ({
      ...field,
      fieldId: field.id,
      label: field.name,
      dataType: field.dataType ?? copy.unknownType,
      inputIndex,
    }))
  );
  return (
    <JoinPairFields
      copy={{ ...pairing, open: copy.compareColumns }}
      fields={entries}
      inputIds={['left', 'right']}
      revision={0}
      toggleSlot="canvas-pending-join-compare-columns"
      onPair={(left, right) => incompatiblePairMessage(left, right, copy)}
    />
  );
}

export function CanvasPendingJoinConfiguration({
  action,
  fields,
  formula,
  copy,
  onCompareColumns,
  onPendingChange,
  onUpdate,
}: Readonly<{
  action: string;
  fields: readonly (readonly CanvasStagedJoinField[])[] | undefined;
  formula: CanvasStagedJoinFormula | null | undefined;
  copy: ReturnType<typeof resolveCanvasSemanticEditorCopy>;
  onCompareColumns?: () => void;
  onPendingChange: (pending: boolean) => void;
  onUpdate: Parameters<typeof CanvasPendingJoinFormula>[0]['onUpdate'];
}>): JSX.Element {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [formulaPending, setFormulaPending] = useState(false);
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="text-xs"
        data-slot="canvas-staged-operation-reconfigure"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={formulaPending}
        onClick={() => {
          setOpen(!open);
          if (!open) focusAfterCanvasNavigation(`[id="${id}"] :is(button, summary)`);
        }}
      >
        {action}
      </Button>
      {open ? (
        <div id={id} className={styles.conditionChoices}>
          <div hidden={formulaPending}>
            {fields != null ? (
              <CanvasPendingJoinFieldPicker fields={fields} copy={copy.joinRecovery} />
            ) : onCompareColumns != null ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-xs"
                data-slot="canvas-pending-join-compare-columns"
                onClick={onCompareColumns}
              >
                {copy.joinRecovery.compareColumns}
              </Button>
            ) : null}
          </div>
          {formula != null ? (
            <CanvasPendingJoinFormula
              scope={formula}
              inputFields={fields}
              copy={copy}
              onPendingChange={(pending) => {
                setFormulaPending(pending);
                onPendingChange(pending);
              }}
              onUpdate={onUpdate}
            />
          ) : null}
        </div>
      ) : null}
    </>
  );
}
