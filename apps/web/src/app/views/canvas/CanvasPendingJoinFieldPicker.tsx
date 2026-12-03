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
import { joinPairChoices } from './join-condition/joinPairConversion';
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
  formula,
  onChoose,
}: Readonly<{
  fields: readonly (readonly CanvasStagedJoinField[])[];
  copy: FieldCopy;
  formula?: CanvasStagedJoinFormula;
  onChoose?: (formula: string) => void;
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
  const formulaField = (fieldId: string, inputIndex: number) =>
    formula?.fields.find((field) => field.fieldId === fieldId && field.inputIndex === inputIndex);
  const revisionKey = JSON.stringify([entries, formula?.references]);
  return (
    <JoinPairFields
      key={revisionKey}
      copy={{ ...pairing, open: copy.compareColumns }}
      fields={entries}
      inputIds={['left', 'right']}
      revision={0}
      toggleSlot="canvas-pending-join-compare-columns"
      onChoose={onChoose}
      onPair={(left, right) => {
        const choices = joinPairChoices(
          formulaField(left.id, 0),
          formulaField(right.id, 1),
          formula?.provider
        );
        return {
          message: choices.some((choice) => choice.side == null)
            ? ''
            : incompatiblePairMessage(left, right, copy),
          choices,
        };
      }}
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
  const columns = (onChoose?: (formula: string) => void) => {
    if (fields != null)
      return (
        <CanvasPendingJoinFieldPicker
          fields={fields}
          copy={copy.joinRecovery}
          formula={formula ?? undefined}
          onChoose={onChoose}
        />
      );
    if (onCompareColumns == null) return null;
    return (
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
    );
  };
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
            >
              {columns}
            </CanvasPendingJoinFormula>
          ) : (
            columns()
          )}
        </div>
      ) : null}
    </>
  );
}
