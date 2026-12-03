/** Searchable operands and admitted function signatures; insertion is a draft-only gesture. */
import { useState } from 'react';
import { GripVertical } from 'lucide-react';
import { Input } from '../../components/ui/input';
import type { CanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type { FormulaSuggestion } from './canvasFormulaAssist';
import type { DerivedOutputFormulaDragScope } from './DerivedOutputFormulaForm';
import { writeCanvasRelationalFieldDrag } from './canvasRelationalTreeDrag';
import './derivedOutputFormula.css';

export type FormulaUnavailableField = Readonly<{ label: string; detail: string }>;

const operators = [' + ', ' - ', ' * ', ' / ', '(', ')'].map((text): FormulaSuggestion => ({
  kind: 'literal',
  label: text.trim(),
  text,
  detail: '',
}));

export function FormulaEditorTools({
  copy,
  disabled,
  suggestions,
  onInsert,
}: Readonly<{
  copy: CanvasSemanticEditorCopy['derivedOutput'];
  disabled: boolean;
  suggestions: readonly FormulaSuggestion[];
  onInsert: (item: FormulaSuggestion) => void;
}>): JSX.Element {
  const literals = suggestions.filter((item) => item.kind === 'literal');
  return (
    <div className="formula-tools" aria-label={copy.constantsAndOperators}>
      {[...literals, ...operators].map((item) => {
        const emptyText = item.text === "''" ? copy.emptyText : undefined;
        return (
          <button
            type="button"
            key={item.text}
            disabled={disabled}
            onClick={() => onInsert(item)}
            title={emptyText}
          >
            {emptyText ?? item.label}
          </button>
        );
      })}
    </div>
  );
}

function FormulaPaletteItem({
  item,
  dragScope,
  disabled,
  onInsert,
}: Readonly<{
  item: FormulaSuggestion;
  dragScope: DerivedOutputFormulaDragScope;
  disabled: boolean;
  onInsert: (suggestion: FormulaSuggestion) => void;
}>): JSX.Element {
  const field = item.kind === 'field';
  return (
    <button
      type="button"
      disabled={disabled}
      className="formula-palette-item"
      data-slot="formula-operand"
      data-kind={item.kind}
      data-origin={item.origin}
      title={item.detail}
      draggable={!disabled && field}
      onDragStart={(event) => {
        event.stopPropagation();
        const reference = dragScope.references.find((entry) => entry.fieldId === item.fieldId);
        if (disabled || reference == null) {
          event.preventDefault();
          return;
        }
        writeCanvasRelationalFieldDrag(event.dataTransfer, {
          ...reference,
          rootId: dragScope.rootId,
          revision: dragScope.revision,
        });
      }}
      onClick={() => onInsert(item)}
    >
      {field ? <GripVertical size={12} aria-hidden="true" /> : <span aria-hidden="true">ƒ</span>}
      <span>{item.label}</span>
      <small>{item.detail}</small>
    </button>
  );
}

function FormulaUnavailableFields({
  fields,
  label,
}: Readonly<{
  fields: readonly FormulaUnavailableField[];
  label: string;
}>): JSX.Element | null {
  if (fields.length === 0) return null;
  return (
    <section aria-label={label}>
      <h4 className="formula-palette-group-heading">{label}</h4>
      <ul>
        {fields.map((field) => (
          <li
            key={field.label}
            className="formula-palette-item formula-unavailable-field"
            data-slot="formula-unavailable-field"
          >
            <span title={field.label}>{field.label}</span>
            <small>{field.detail}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DerivedOutputFormulaPalette({
  suggestions,
  unavailableFields = [],
  dragScope,
  copy,
  disabled,
  onInsert,
}: Readonly<{
  suggestions: readonly FormulaSuggestion[];
  unavailableFields?: readonly FormulaUnavailableField[];
  dragScope: DerivedOutputFormulaDragScope;
  copy: CanvasSemanticEditorCopy['derivedOutput'];
  disabled: boolean;
  onInsert: (suggestion: FormulaSuggestion) => void;
}>): JSX.Element {
  const [group, setGroup] = useState<'field' | 'function'>('field');
  const [search, setSearch] = useState('');
  const searchTerm = search.trim().toLocaleLowerCase();
  const matches = (item: FormulaUnavailableField) =>
    item.label.toLocaleLowerCase().includes(searchTerm);
  const visible = suggestions.filter((item) => item.kind === group).filter(matches);
  const unavailable = group === 'field' ? unavailableFields.filter(matches) : [];
  const groups =
    group === 'field'
      ? (['input', 'calculated'] as const).map((origin) => ({
          origin,
          label: origin === 'input' ? copy.inputFields : copy.calculatedFields,
          items: visible.filter((item) => (item.origin ?? 'input') === origin),
        }))
      : [{ origin: 'function', label: copy.functions, items: visible }];
  return (
    <section className="formula-palette" aria-label={copy.availableFields}>
      <div className="formula-palette-tabs">
        {(['field', 'function'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={group === kind}
            onClick={() => setGroup(kind)}
          >
            {kind === 'field' ? copy.availableFields : copy.functions}
          </button>
        ))}
      </div>
      <Input
        type="search"
        value={search}
        aria-label={copy.search}
        placeholder={copy.search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="formula-palette-groups">
        {groups
          .filter((section) => section.items.length > 0)
          .map((section) => (
            <section
              key={section.origin}
              data-slot={`formula-${section.origin}-fields`}
              aria-label={section.label}
            >
              {group === 'field' ? (
                <h4 className="formula-palette-group-heading">{section.label}</h4>
              ) : null}
              <ul className="formula-palette-items">
                {section.items.map((item) => (
                  <li key={`${item.kind}/${item.fieldId ?? item.label}`}>
                    <FormulaPaletteItem
                      item={item}
                      dragScope={dragScope}
                      disabled={disabled}
                      onInsert={onInsert}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        <FormulaUnavailableFields fields={unavailable} label={copy.unsupportedFieldTypes} />
      </div>
      {visible.length + unavailable.length === 0 ? (
        <p className="formula-muted">{copy.noMatches}</p>
      ) : null}
    </section>
  );
}
