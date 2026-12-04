/** Edit the initial predicate using the shared JOIN formula controls. */
import { useId, useMemo, useState, type ReactNode } from 'react';
import { CanvasJoinPredicateFormulaTemplate } from './CanvasJoinPredicateFormulaTemplate';
import { DerivedOutputFormulaEditor } from './DerivedOutputFormulaEditor';
import { formulaSuggestions } from './canvasFormulaAssist';
import { inspectJoinFormula, joinPredicateOperandName } from './canvasJoinPredicateFormula';
import type { CanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import {
  prepareCanvasStagedJoinFormula,
  type CanvasStagedJoinFormula,
} from './canvasStagedJoinFormula';
import type { CanvasRelationalTreeAuthoringDto } from './canvasRelationalTreeAuthoringView';
import { resolveCanvasReadFieldEligibility } from './canvasInputFieldEligibility';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';
import type { CanvasStagedJoinField } from './canvasStagedCompositionConfiguration';
import { JoinPredicateSqlPreview } from './join-condition/JoinPredicateSqlPreview';
import { useJoinDraftPending } from './join-condition/useJoinDraftPending';

export function useCanvasPendingJoinFormula(
  staged: CanvasStagedOperation | undefined,
  {
    inputs,
    pendingSources,
    stagedOperations,
    draft,
    transformNode,
    nodes,
    edges,
  }: CanvasRelationalTreeAuthoringDto
) {
  const nodeId = transformNode.id;
  return useMemo(
    () =>
      staged == null
        ? null
        : prepareCanvasStagedJoinFormula(
            staged,
            [inputs, pendingSources, stagedOperations, draft],
            (document) => resolveCanvasReadFieldEligibility({ document, nodeId, nodes, edges })
          ),
    [staged, inputs, pendingSources, stagedOperations, draft, nodeId, nodes, edges]
  );
}

type Props = Readonly<{
  scope: CanvasStagedJoinFormula;
  inputFields?: readonly (readonly CanvasStagedJoinField[])[];
  copy: CanvasSemanticEditorCopy;
  onPendingChange: (pending: boolean) => void;
  children?: (onChoose: (formula: string) => void) => ReactNode;
  onUpdate: (
    update: Pick<CanvasStagedOperation, 'operation' | 'semanticDocument'>
  ) => void | boolean;
}>;

type PendingFormulaDraft = Readonly<{
  scope: CanvasStagedJoinFormula;
  formula: string;
  startExpanded: boolean;
}>;

function usePendingFormulaDraft(scope: CanvasStagedJoinFormula, copy: Props['copy']) {
  const [draft, setDraft] = useState<PendingFormulaDraft | null>(null);
  const pending = draft != null;
  const stale = draft != null && draft.scope !== scope;
  const formula = draft?.formula ?? '';
  const validation = useMemo(
    () => inspectJoinFormula(formula, scope.compile, copy.joinFormula),
    [scope, formula, copy.joinFormula]
  );
  return { draft, pending, stale, formula, setDraft, ...validation };
}

function unavailableJoinFields(
  inputFields: NonNullable<Props['inputFields']>,
  scope: CanvasStagedJoinFormula,
  unknownType: string
) {
  const admitted = new Set(scope.fields.map((field) => field.name));
  return inputFields
    .flatMap((fields, port) =>
      fields.map((field) => ({
        label: joinPredicateOperandName(port, field.name),
        detail: field.dataType ?? unknownType,
      }))
    )
    .filter((field) => !admitted.has(field.label));
}

function savePendingJoin(
  scope: CanvasStagedJoinFormula,
  result: ReturnType<typeof scope.compile>,
  update: Props['onUpdate']
) {
  try {
    const { operation, semanticDocument } = scope.configure(result);
    return update({ operation, semanticDocument }) !== false;
  } catch {
    return false;
  }
}

function usePendingFormulaActions(
  rootId: string,
  state: ReturnType<typeof usePendingFormulaDraft>,
  { scope, copy, onUpdate }: Pick<Props, 'scope' | 'copy' | 'onUpdate'>
) {
  const [error, setError] = useState<string | null>(null);
  const { draft, setDraft, stale, result } = state;
  const close = () => {
    setError(null);
    setDraft(null);
    focusAfterCanvasNavigation(`[id="${rootId}"] [data-slot="join-predicate-formula-open"]`);
  };
  const open = (seed = '') => {
    setDraft({ scope, formula: seed, startExpanded: seed !== '' });
    focusAfterCanvasNavigation(
      `[id="${rootId}"] [data-slot="join-predicate-formula"] input[type="search"]`
    );
  };
  const save = () => {
    if (stale || result == null) return;
    if (savePendingJoin(scope, result, onUpdate)) close();
    else setError(copy.joinFormula.failed);
  };
  const updateText = (value: string) => {
    if (draft == null) return;
    setError(null);
    setDraft({ ...draft, formula: value });
  };
  return {
    close,
    open,
    save,
    updateText,
    error,
    onInvalidDrop: () => setError(copy.joinFormula.invalid),
  };
}

export function CanvasPendingJoinFormula({
  scope,
  inputFields,
  copy,
  onPendingChange,
  onUpdate,
  children,
}: Props) {
  const rootId = useId();
  const state = usePendingFormulaDraft(scope, copy);
  const { draft, pending, stale, formula, result, error: diagnostic } = state;
  const actions = usePendingFormulaActions(rootId, state, { scope, copy, onUpdate });
  useJoinDraftPending(pending, onPendingChange);
  const suggestions = useMemo(() => formulaSuggestions(scope.fields, scope.provider), [scope]);
  const unavailableFields = useMemo(
    () => unavailableJoinFields(inputFields ?? [], scope, copy.joinRecovery.unknownType),
    [copy.joinRecovery.unknownType, inputFields, scope]
  );
  const currentResult = stale ? null : result;
  return (
    <div id={rootId}>
      <div hidden={pending}>{children?.(actions.open)}</div>
      <CanvasJoinPredicateFormulaTemplate
        copy={copy.joinFormula}
        editing={pending}
        busy={false}
        editDisabled={false}
        saveDisabled={stale || result == null}
        error={stale ? copy.derivedOutput.stale : (actions.error ?? diagnostic)}
        preview={
          currentResult == null ? null : (
            <JoinPredicateSqlPreview
              compiled={currentResult}
              inputs={scope.sqlInputs}
              copy={copy.joinFormula}
            />
          )
        }
        editor={
          <DerivedOutputFormulaEditor
            formula={formula}
            startExpanded={draft?.startExpanded}
            suggestions={suggestions}
            unavailableFields={unavailableFields}
            dragScope={{ rootId, revision: 0, references: scope.references }}
            copy={copy.derivedOutput}
            disabled={stale}
            diagnostic={diagnostic ?? undefined}
            onChange={actions.updateText}
            onInvalidDrop={actions.onInvalidDrop}
          />
        }
        onEdit={() => actions.open()}
        onCancel={actions.close}
        onSubmit={actions.save}
        children={null}
      />
    </div>
  );
}
