/** Coordinate local editor gestures; the formula string remains the only draft authority. */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import {
  MonacoCodeEditor,
  type MonacoCodeEditorMount,
} from '../../components/monaco/MonacoCodeEditor';
import { Button } from '../../components/ui/button';
import type { CanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type { FormulaSuggestion } from './canvasFormulaAssist';
import type { DerivedOutputFormulaDragScope } from './DerivedOutputFormulaForm';
import {
  DerivedOutputFormulaPalette,
  FormulaEditorTools,
  type FormulaUnavailableField,
} from './DerivedOutputFormulaPalette';
import { configureFormulaEditor } from './canvasFormulaMonaco';
import {
  CANVAS_RELATIONAL_FIELD_DRAG_TYPE,
  readCanvasRelationalFieldDrag,
} from './canvasRelationalTreeDrag';

function allowFormulaFieldDrop(event: DragEvent): void {
  if (!event.dataTransfer.types.includes(CANVAS_RELATIONAL_FIELD_DRAG_TYPE)) return;
  event.preventDefault();
  event.stopPropagation();
  event.dataTransfer.dropEffect = 'copy';
}

function findDroppedFormulaField(
  transfer: DataTransfer,
  scope: DerivedOutputFormulaDragScope,
  suggestions: readonly FormulaSuggestion[]
): FormulaSuggestion | undefined {
  const reference = readCanvasRelationalFieldDrag(transfer);
  if (reference?.rootId !== scope.rootId || reference.revision !== scope.revision) return;
  const field = scope.references.find(
    (item) => item.fieldId === reference.fieldId && item.relationId === reference.relationId
  );
  return suggestions.find((item) => item.kind === 'field' && item.label === field?.name);
}

function handleFormulaFieldDrop(
  event: DragEvent,
  options: Readonly<{
    disabled: boolean;
    dragScope: DerivedOutputFormulaDragScope;
    suggestions: readonly FormulaSuggestion[];
    onInvalidDrop: () => void;
    insert: (suggestion: FormulaSuggestion) => void;
  }>
): void {
  event.preventDefault();
  event.stopPropagation();
  if (options.disabled) return;
  const suggestion = findDroppedFormulaField(
    event.dataTransfer,
    options.dragScope,
    options.suggestions
  );
  if (suggestion == null) options.onInvalidDrop();
  else options.insert(suggestion);
}

function insertFormulaSuggestion(
  editor: Parameters<MonacoCodeEditorMount>[0],
  item: FormulaSuggestion
): void {
  const model = editor.getModel();
  const range = editor.getSelection();
  if (model == null || range == null) return;
  const start = model.getOffsetAt(range.getStartPosition());
  const selected = model.getValueInRange(range);
  const template =
    item.template ??
    `${item.text}({column}${', '.repeat(Math.max(0, (item.argumentCount ?? 1) - 1))})`;
  const isFunction = item.kind === 'function';
  const text = isFunction ? template.replace('{column}', selected) : item.text;
  const cursorOffset = isFunction ? template.indexOf('{column}') + selected.length : text.length;
  editor.pushUndoStop();
  editor.executeEdits('formula-insert', [{ range, text, forceMoveMarkers: true }]);
  editor.setPosition(model.getPositionAt(start + cursorOffset));
  editor.pushUndoStop();
  editor.focus();
}

function FormulaEditorHeading({
  copy,
  expanded,
  editorId,
  onToggle,
}: Readonly<{
  copy: CanvasSemanticEditorCopy['derivedOutput'];
  expanded: boolean;
  editorId: string;
  onToggle: () => void;
}>): JSX.Element {
  const ResizeIcon = expanded ? ChevronRight : ChevronLeft;
  const label = expanded ? copy.restoreEditorWidth : copy.expandEditor;
  return (
    <div className="formula-editor-heading">
      <div className="formula-heading-label">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-6"
          data-slot="formula-width-toggle"
          aria-label={label}
          title={label}
          aria-expanded={expanded}
          aria-controls={editorId}
          onClick={onToggle}
        >
          <ResizeIcon aria-hidden="true" className="size-4" />
        </Button>
        <span>{copy.formulaLabel}</span>
      </div>
      <small>{copy.completionHint}</small>
    </div>
  );
}

export function DerivedOutputFormulaEditor({
  formula,
  suggestions,
  unavailableFields,
  dragScope,
  copy,
  disabled,
  diagnostic,
  onChange,
  onInvalidDrop,
}: Readonly<{
  formula: string;
  suggestions: readonly FormulaSuggestion[];
  unavailableFields?: readonly FormulaUnavailableField[];
  dragScope: DerivedOutputFormulaDragScope;
  copy: CanvasSemanticEditorCopy['derivedOutput'];
  disabled: boolean;
  diagnostic?: string;
  onChange: (formula: string) => void;
  onInvalidDrop: () => void;
}>): JSX.Element {
  const id = useId();
  const [ready, setReady] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const editor = useRef<Parameters<MonacoCodeEditorMount>[0] | null>(null);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      cleanup.current?.();
      editor.current = null;
    },
    []
  );
  const insert = (item: FormulaSuggestion) => {
    if (!disabled && editor.current != null) insertFormulaSuggestion(editor.current, item);
  };
  const insertionDisabled = disabled || !ready;
  return (
    <div className="formula-workspace" data-formula-expanded={expanded}>
      <DerivedOutputFormulaPalette
        suggestions={suggestions}
        unavailableFields={unavailableFields}
        dragScope={dragScope}
        copy={copy}
        disabled={insertionDisabled}
        onInsert={insert}
      />
      <FormulaEditorHeading
        copy={copy}
        editorId={id}
        expanded={expanded}
        onToggle={() => setExpanded((current) => !current)}
      />
      <div
        id={id}
        data-slot="formula-editor"
        onDragOver={disabled ? undefined : allowFormulaFieldDrop}
        onDropCapture={(event) =>
          handleFormulaFieldDrop(event, { disabled, dragScope, suggestions, onInvalidDrop, insert })
        }
      >
        <MonacoCodeEditor
          ariaLabel={copy.formulaLabel}
          loadingLabel={copy.loadingEditor}
          containerClassName="formula-code-surface"
          language="dvt-formula"
          path={`inmemory://dvt/formula/${encodeURIComponent(id)}`}
          value={formula}
          readOnly={disabled}
          onChange={onChange}
          diagnostics={
            diagnostic == null
              ? []
              : [{ message: diagnostic, startOffset: 0, endOffset: formula.length }]
          }
          onMount={(instance, monaco) => {
            cleanup.current?.();
            editor.current = instance;
            cleanup.current = configureFormulaEditor(instance, monaco, suggestions);
            setReady(true);
          }}
        />
      </div>
      <FormulaEditorTools
        copy={copy}
        disabled={insertionDisabled}
        suggestions={suggestions}
        onInsert={insert}
      />
    </div>
  );
}
