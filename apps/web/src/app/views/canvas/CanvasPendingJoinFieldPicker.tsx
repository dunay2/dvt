/** Inspect the explicit pair when a staged JOIN has no executable predicate. */
import { useId, useState } from 'react';
import { Button } from '../../components/ui/button';
import { CanvasPendingJoinFormula } from './CanvasPendingJoinFormula';
import type { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type { CanvasStagedJoinField } from './canvasStagedCompositionConfiguration';
import type { CanvasStagedJoinFormula } from './canvasStagedJoinFormula';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';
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

function JoinFieldChoice({
  id,
  label,
  fields,
  selected,
  onChange,
  copy,
}: Readonly<{
  id: string;
  label: string;
  fields: readonly CanvasStagedJoinField[];
  selected: string;
  onChange: (fieldId: string) => void;
  copy: FieldCopy;
}>): JSX.Element {
  return (
    <label className={styles.fieldChoice}>
      {label}
      <select
        id={id}
        data-slot="canvas-staged-join-field"
        className={styles.fieldSelect}
        value={selected}
        onChange={(event) => onChange(event.currentTarget.value)}
      >
        <option value="">{copy.chooseField}</option>
        {fields.map((field) => (
          <option key={field.id} value={field.id}>
            {fieldLabel(field, copy)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CanvasPendingJoinFieldPicker({
  fields: [leftFields = [], rightFields = []],
  copy,
}: Readonly<{
  fields: readonly (readonly CanvasStagedJoinField[])[];
  copy: FieldCopy;
}>): JSX.Element {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');
  const left = leftFields.find((field) => field.id === leftId);
  const right = rightFields.find((field) => field.id === rightId);
  const message =
    left == null || right == null
      ? copy.chooseFieldsHint
      : incompatiblePairMessage(left, right, copy);
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="text-xs"
        data-slot="canvas-pending-join-compare-columns"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          setOpen(!open);
          if (!open) focusAfterCanvasNavigation(`[id="${id}-left"]`);
        }}
      >
        {copy.compareColumns}
      </Button>
      {open ? (
        <div id={id} className={styles.fieldPicker}>
          <JoinFieldChoice
            id={`${id}-left`}
            label={copy.leftField}
            fields={leftFields}
            selected={left?.id ?? ''}
            onChange={setLeftId}
            copy={copy}
          />
          <JoinFieldChoice
            id={`${id}-right`}
            label={copy.rightField}
            fields={rightFields}
            selected={right?.id ?? ''}
            onChange={setRightId}
            copy={copy}
          />
          <p role="status">{message}</p>
        </div>
      ) : null}
    </>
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
          if (!open) focusAfterCanvasNavigation(`[id="${id}"] button`);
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
