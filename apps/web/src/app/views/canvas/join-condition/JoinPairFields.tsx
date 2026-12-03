/** Present JOIN inputs and send field pairing intent to the existing condition editor. */
import { useId, useState, type DragEvent } from 'react';
import { Input } from '../../../components/ui/input';
import {
  CANVAS_RELATIONAL_FIELD_DRAG_TYPE,
  readCanvasRelationalFieldDrag,
  writeCanvasRelationalFieldDrag,
  type CanvasRelationalFieldReference,
} from '../canvasRelationalTreeDrag';
import type { JoinConditionCopy } from './copy';
import styles from '../SemanticWorkbenchJoinConditionEditor.module.css';

type JoinPairField = Readonly<{
  fieldId: string;
  label: string;
  dataType: string;
  inputIndex: number;
}>;
type Props<Field extends JoinPairField> = Readonly<{
  copy: JoinConditionCopy['pairing'];
  fields: readonly Field[];
  inputIds: readonly [string, string];
  revision: number;
  disabled?: boolean;
  toggleSlot?: string;
  onPair: (left: Field, right: Field) => string | undefined;
}>;
type Port = 0 | 1;
type Column = Pick<Props<JoinPairField>, 'copy' | 'fields' | 'inputIds' | 'revision' | 'disabled'> &
  Readonly<{
    side: Port;
    rootId: string;
    selected?: CanvasRelationalFieldReference;
    onSelect: (reference: CanvasRelationalFieldReference) => void;
    onDropField: (
      first: CanvasRelationalFieldReference,
      second: CanvasRelationalFieldReference
    ) => void;
  }>;

function PairInput({
  copy,
  fields,
  inputIds,
  revision,
  disabled,
  side,
  rootId,
  selected,
  onSelect,
  onDropField,
}: Column) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase();
  const visible = fields.filter(
    (field) => field.inputIndex === side && field.label.toLocaleLowerCase().includes(query)
  );
  const relationId = inputIds[side];
  const slot = side === 0 ? 'join-pair-left' : 'join-pair-right';
  const allowDrop = (event: DragEvent) => {
    if (!disabled && event.dataTransfer.types.includes(CANVAS_RELATIONAL_FIELD_DRAG_TYPE)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
  };
  return (
    <section className={styles.pairInput} data-slot={slot} aria-label={copy.input[side]}>
      <h4 className={styles.heading}>{copy.input[side]}</h4>
      <Input
        type="search"
        aria-label={copy.search[side]}
        placeholder={copy.searchPlaceholder}
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
      />
      {visible.length === 0 ? <p className={styles.pairHint}>{copy.empty}</p> : null}
      <ul className={styles.pairFields}>
        {visible.map(({ fieldId, label, dataType }) => {
          const field = { fieldId, relationId, revision, rootId };
          return (
            <li key={fieldId}>
              <button
                type="button"
                className={styles.pairField}
                aria-pressed={selected?.relationId === relationId && selected.fieldId === fieldId}
                disabled={disabled}
                draggable={!disabled}
                onClick={() => onSelect(field)}
                onDragStart={(event) => writeCanvasRelationalFieldDrag(event.dataTransfer, field)}
                onDragOver={allowDrop}
                onDrop={(event) => {
                  if (disabled) return;
                  const source = readCanvasRelationalFieldDrag(event.dataTransfer);
                  if (source == null) return;
                  event.preventDefault();
                  event.stopPropagation();
                  onDropField(source, field);
                }}
              >
                <span>{label}</span>
                <small>{dataType}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function JoinPairFields<Field extends JoinPairField>(props: Props<Field>) {
  const rootId = useId();
  const [choice, setChoice] = useState<CanvasRelationalFieldReference>();
  const [feedback, setFeedback] = useState<string>();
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
    if (
      firstField == null ||
      secondField == null ||
      firstField.inputIndex === secondField.inputIndex
    )
      return;
    const [left, right] =
      firstField.inputIndex === 0 ? [firstField, secondField] : [secondField, firstField];
    setFeedback(props.onPair(left, right));
    setChoice(undefined);
  };
  const select = (field: CanvasRelationalFieldReference): void => {
    if (selected == null || selected.relationId === field.relationId) {
      setChoice(field);
      setFeedback(undefined);
      return;
    }
    pair(selected, field);
  };
  return (
    <details className={styles.pairPicker} data-slot="join-pair-fields">
      <summary data-slot={props.toggleSlot}>{props.copy.open}</summary>
      <p className={styles.pairHint}>{props.copy.hint}</p>
      <div className={styles.pairInputs}>
        {([0, 1] as const).map((side) => (
          <PairInput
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
      {feedback == null ? null : (
        <p role="status" className={styles.pairFeedback}>
          {feedback}
        </p>
      )}
    </details>
  );
}
