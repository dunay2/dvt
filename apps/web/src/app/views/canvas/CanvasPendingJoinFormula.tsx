/** Edit the initial predicate using the shared JOIN formula controls. */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CanvasJoinPredicateFormulaTemplate } from './CanvasJoinPredicateFormulaTemplate';
import { DerivedOutputFormulaEditor } from './DerivedOutputFormulaEditor';
import { formulaSuggestions } from './canvasFormulaAssist';
import { JoinPredicateFormulaError, joinPredicateOperandName } from './canvasJoinPredicateFormula';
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
  onUpdate: (
    update: Pick<CanvasStagedOperation, 'operation' | 'semanticDocument'>
  ) => void | boolean;
}>;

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

function readFormula(scope: CanvasStagedJoinFormula, formula: string, copy: Props['copy']) {
  if (formula.trim() === '') return { result: null, error: null };
  try {
    return { result: scope.compile(formula), error: null };
  } catch (cause) {
    return {
      result: null,
      error:
        cause instanceof JoinPredicateFormulaError
          ? copy.joinFormula[cause.reason]
          : copy.joinFormula.invalid,
    };
  }
}

export function CanvasPendingJoinFormula({
  scope,
  inputFields,
  copy,
  onPendingChange,
  onUpdate,
}: Props) {
  const rootId = useId();
  const [draft, setDraft] = useState<Readonly<{
    scope: CanvasStagedJoinFormula;
    formula: string;
  }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = draft != null;
  const pendingChange = useRef(onPendingChange);
  pendingChange.current = onPendingChange;
  useEffect(() => {
    pendingChange.current(pending);
    return () => pendingChange.current(false);
  }, [pending]);
  const stale = draft != null && draft.scope !== scope;
  const formula = draft?.formula ?? '';
  const { result, error: diagnostic } = useMemo(
    () => readFormula(scope, formula, copy),
    [scope, formula, copy]
  );
  const suggestions = useMemo(() => formulaSuggestions(scope.fields, scope.provider), [scope]);
  const unavailableFields = useMemo(
    () => unavailableJoinFields(inputFields ?? [], scope, copy.joinRecovery.unknownType),
    [copy.joinRecovery.unknownType, inputFields, scope]
  );
  const close = () => {
    setError(null);
    setDraft(null);
    focusAfterCanvasNavigation(`[id="${rootId}"] [data-slot="join-predicate-formula-open"]`);
  };
  const save = () => {
    if (stale || result == null) return;
    try {
      const { operation, semanticDocument } = scope.configure(result);
      if (onUpdate({ operation, semanticDocument }) !== false) {
        close();
        return;
      }
    } catch {
      // The canonical candidate could no longer be materialized.
    }
    setError(copy.joinFormula.failed);
  };
  return (
    <div id={rootId}>
      <CanvasJoinPredicateFormulaTemplate
        copy={copy.joinFormula}
        editing={pending}
        busy={false}
        editDisabled={false}
        saveDisabled={stale || result == null}
        error={stale ? copy.derivedOutput.stale : (error ?? diagnostic)}
        editor={
          pending ? (
            <DerivedOutputFormulaEditor
              formula={formula}
              suggestions={suggestions}
              unavailableFields={unavailableFields}
              dragScope={{ rootId, revision: 0, references: scope.references }}
              copy={copy.derivedOutput}
              disabled={stale}
              diagnostic={diagnostic ?? undefined}
              onChange={(value) => {
                setError(null);
                setDraft({ scope, formula: value });
              }}
              onInvalidDrop={() => setError(copy.joinFormula.invalid)}
            />
          ) : null
        }
        onEdit={() => {
          setDraft({ scope, formula: '' });
          focusAfterCanvasNavigation(`[id="${rootId}"] input[type="search"]`);
        }}
        onCancel={close}
        onSubmit={save}
        children={null}
      />
    </div>
  );
}
