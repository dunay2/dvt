/** Present one searchable JOIN input and its field drag targets. */
import { useState, type DragEvent } from 'react';
import { Input } from '../../../components/ui/input';
import {
  CANVAS_RELATIONAL_FIELD_DRAG_TYPE,
  readCanvasRelationalFieldDrag,
  writeCanvasRelationalFieldDrag,
  type CanvasRelationalFieldReference,
} from '../canvasRelationalTreeDrag';
import type { JoinConditionCopy } from './copy';
import styles from '../SemanticWorkbenchJoinConditionEditor.module.css';

export type JoinPairField = Readonly<{
  fieldId: string;
  label: string;
  dataType: string;
  inputIndex: number;
  inCondition?: boolean;
}>;
export type JoinPairInputProps<Field extends JoinPairField = JoinPairField> = Readonly<{
  copy: JoinConditionCopy['pairing'];
  fields: readonly Field[];
  inputIds: readonly [string, string];
  revision: number;
  disabled?: boolean;
}>;
type Port = 0 | 1;

type Column = JoinPairInputProps &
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

function PairFieldButton({
  field,
  reference,
  selected,
  conditionLabel,
  disabled,
  onSelect,
  onDropField,
}: Readonly<{
  field: JoinPairField;
  reference: CanvasRelationalFieldReference;
  selected: boolean;
  conditionLabel: string;
  disabled?: boolean;
  onSelect: Column['onSelect'];
  onDropField: Column['onDropField'];
}>) {
  const allowDrop = (event: DragEvent) => {
    if (disabled) return;
    if (!event.dataTransfer.types.includes(CANVAS_RELATIONAL_FIELD_DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };
  const drop = (event: DragEvent) => {
    if (disabled) return;
    const source = readCanvasRelationalFieldDrag(event.dataTransfer);
    if (source == null) return;
    event.preventDefault();
    event.stopPropagation();
    onDropField(source, reference);
  };
  return (
    <button
      type="button"
      className={styles.pairField}
      title={field.label}
      data-condition-field={field.inCondition}
      aria-description={field.inCondition ? conditionLabel : undefined}
      aria-pressed={selected}
      disabled={disabled}
      draggable={!disabled}
      onClick={() => onSelect(reference)}
      onDragStart={(event) => writeCanvasRelationalFieldDrag(event.dataTransfer, reference)}
      onDragOver={allowDrop}
      onDrop={drop}
    >
      <span>{field.label}</span>
      <small>{field.dataType}</small>
    </button>
  );
}

export function JoinPairInput({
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
        {visible.map((field) => (
          <li key={field.fieldId}>
            <PairFieldButton
              field={field}
              reference={{ fieldId: field.fieldId, relationId, revision, rootId }}
              selected={selected?.relationId === relationId && selected.fieldId === field.fieldId}
              conditionLabel={copy.used}
              disabled={disabled}
              onSelect={onSelect}
              onDropField={onDropField}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
