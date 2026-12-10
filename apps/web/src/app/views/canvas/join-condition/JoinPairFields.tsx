/** Present JOIN inputs and send field pairing intent to the existing condition editor. */
import { useId, useState } from 'react';
import type { CanvasRelationalFieldReference } from '../canvasRelationalTreeDrag';
import type { JoinPairChoice } from './joinPairConversion';
import { Button } from '../../../components/ui/button';
import styles from '../SemanticWorkbenchJoinConditionEditor.module.css';

import { JoinPairInput, type JoinPairField, type JoinPairInputProps } from './JoinPairInput';
type PairFeedback = Readonly<{ message: string; choices: readonly JoinPairChoice[] }>;
type Props<Field extends JoinPairField> = JoinPairInputProps<Field> &
  Readonly<{
    toggleSlot?: string;
    onPair: (left: Field, right: Field) => string | PairFeedback | undefined;
    onChoose?: (formula: string) => void;
  }>;
export function JoinPairFields<Field extends JoinPairField>(props: Props<Field>) {
  const rootId = useId();
  const [choice, setChoice] = useState<CanvasRelationalFieldReference>();
  const [result, setResult] = useState<
    Readonly<{
      revision: number;
      feedback: string | PairFeedback | undefined;
    }>
  >();
  const feedback = result?.revision === props.revision ? result.feedback : undefined;
  const selected = choice?.revision === props.revision ? choice : undefined;
  const fieldFor = (reference: CanvasRelationalFieldReference): Field | undefined => {
    if (reference.rootId !== rootId || reference.revision !== props.revision) return;
    return props.fields.find(
      (field) =>
        field.fieldId === reference.fieldId &&
        props.inputIds[field.inputIndex] === reference.relationId
    );
  };
  const pair = (
    first: CanvasRelationalFieldReference,
    second: CanvasRelationalFieldReference
  ): void => {
    if (props.disabled) return;
    const firstField = fieldFor(first);
    const secondField = fieldFor(second);
    if (firstField == null || secondField == null) return;
    if (firstField.inputIndex === secondField.inputIndex) return;
    const [left, right] =
      firstField.inputIndex === 0 ? [firstField, secondField] : [secondField, firstField];
    setResult({ revision: props.revision, feedback: props.onPair(left, right) });
    setChoice(undefined);
  };
  const select = (field: CanvasRelationalFieldReference): void => {
    if (selected == null || selected.relationId === field.relationId) {
      setChoice(field);
      setResult(undefined);
      return;
    }
    pair(selected, field);
  };
  const contents = (
    <>
      <div className={styles.pairInputs}>
        {([0, 1] as const).map((side) => (
          <JoinPairInput
            key={side}
            side={side}
            rootId={rootId}
            copy={props.copy}
            fields={props.fields}
            inputIds={props.inputIds}
            revision={props.revision}
            disabled={props.disabled}
            selected={selected}
            onSelect={select}
            onDropField={pair}
          />
        ))}
      </div>
      <JoinPairFeedback
        feedback={feedback}
        copy={props.copy}
        onChoose={props.disabled ? undefined : props.onChoose}
      />
    </>
  );
  if (props.toggleSlot == null)
    return (
      <section data-slot="join-pair-fields" aria-label={props.copy.open}>
        {contents}
      </section>
    );
  return (
    <details className={styles.pairPicker} data-slot="join-pair-fields">
      <summary data-slot={props.toggleSlot}>{props.copy.open}</summary>
      {contents}
    </details>
  );
}

function JoinPairFeedback({
  feedback,
  copy,
  onChoose,
}: Readonly<{
  feedback?: string | PairFeedback;
  copy: Props<JoinPairField>['copy'];
  onChoose?: (formula: string) => void;
}>) {
  if (feedback == null) return null;
  const selection = typeof feedback === 'string' ? { message: feedback, choices: [] } : feedback;
  return (
    <div className={styles.pairActionGroup}>
      {selection.message && (
        <p role="status" className={styles.pairFeedback}>
          {selection.message}
        </p>
      )}
      {onChoose != null &&
        selection.choices.map(({ side, type, formula }) => (
          <Button
            type="button"
            size="sm"
            variant="outline"
            key={formula}
            onClick={() => onChoose(formula)}
          >
            {side == null || type == null ? copy.usePair : copy.convert(side, type)}
          </Button>
        ))}
    </div>
  );
}
