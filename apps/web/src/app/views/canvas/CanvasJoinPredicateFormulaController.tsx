/**
 * Owned concern: coordinate a local JOIN formula draft with the shared editor and existing command.
 * @baseline GH-3612: the full predicate, not a derived output, owns this expression.
 * @decision Reuse provider admission, field suggestions and revision-bound command execution.
 * @consequence Canonical expressions persist; cancel and rejected writes preserve the original JOIN.
 * @version 1.0.0
 */
import { useContext, useMemo, useState, type ReactNode } from 'react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasRelationAnalysisContext } from './CanvasRelationAnalysisContext';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { DerivedOutputFormulaEditor } from './DerivedOutputFormulaEditor';
import { formulaSuggestions } from './canvasFormulaAssist';
import {
  compileJoinPredicateFormula,
  joinPredicateFormulaScope,
  inspectJoinFormula,
  joinPredicateSqlInputs,
  describeJoinConditionFormula,
} from './canvasJoinPredicateFormula';
import { CanvasJoinPredicateFormulaTemplate } from './CanvasJoinPredicateFormulaTemplate';
import { replaceSelectedJoinConditions } from './canvasSelectedJoinPredicate';
import type { SelectedJoin } from './canvasSelectedJoin';
import { useRelationCommand } from './useRelationCommand';
import { SubstraitAnalysisError, type SubstraitDocument } from '@dvt/substrait-analysis';
import type { DvtSubstraitJoinPredicateCondition } from './canvasDvtSubstraitJoinCondition';
import type { CanvasConfiguredJoinPairs } from './join-condition/CanvasConfiguredJoinPairs';
import { JoinPredicateSqlPreview } from './join-condition/JoinPredicateSqlPreview';
import type { ComponentProps } from 'react';

export type JoinPredicateFormulaDraft = Readonly<{
  relationId: string;
  revision: number;
  formula: string;
  startExpanded?: boolean;
}>;

export function CanvasJoinPredicateFormula({
  selected,
  draft,
  onDraftChange,
  onChange,
  disabled,
  editBlocked = false,
  onAccepted,
  children,
}: Readonly<{
  selected: SelectedJoin;
  draft: JoinPredicateFormulaDraft | null;
  onDraftChange: (draft: JoinPredicateFormulaDraft | null) => void;
  onChange: (document: SubstraitDocument) => void;
  disabled: boolean;
  editBlocked?: boolean;
  onAccepted?: () => void;
  children: (
    onEdit: (conditions: readonly DvtSubstraitJoinPredicateCondition[]) => void,
    disabled: boolean,
    pairing?: ComponentProps<typeof CanvasConfiguredJoinPairs>['formula']
  ) => ReactNode;
}>) {
  const analysis = useContext(CanvasRelationAnalysisContext);
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasSemanticEditorCopy(language);
  const command = useRelationCommand(selected.relationId, onChange);
  const [error, setError] = useState<string | null>(null);
  const scope = useMemo(() => {
    const raw = joinPredicateFormulaScope(selected);
    const schemas = selected.inputs.flatMap((input) => input.fields);
    const fields = raw.fields.filter(({ ordinal }) =>
      analysis?.session.allowsInputSchema(schemas[ordinal]!)
    );
    return { ...raw, fields };
  }, [selected, analysis]);
  const sqlInputs = useMemo(() => joinPredicateSqlInputs(selected.inputs), [selected.inputs]);
  const provider = useMemo(() => {
    try {
      return analysis?.session.executionProvider(selected.revision);
    } catch {
      return undefined;
    }
  }, [analysis, selected.revision]);
  const suggestions = useMemo(
    () => (provider == null ? [] : formulaSuggestions(scope.fields, provider)),
    [scope, provider]
  );
  const stale = draft != null && draft.revision !== selected.revision;
  const { result, error: diagnostic } = useMemo(() => {
    if (draft == null || provider == null || stale) return { result: null, error: null };
    const admitted = new Set(scope.fields.map((field) => field.ordinal));
    return inspectJoinFormula(
      draft.formula,
      (formula) =>
        compileJoinPredicateFormula(
          {
            ...selected,
            inputFields: selected.inputFields.filter((field) => admitted.has(field.ordinal)),
          },
          formula,
          provider
        ),
      copy.joinFormula
    );
  }, [draft, selected, provider, stale, scope.fields, copy.joinFormula]);
  const busy = command.state === 'busy';
  const saveDisabled = disabled || busy || result == null;
  const submit = async () => {
    if (saveDisabled || draft == null) return;
    const result = await command.execute((session, request) => {
      if (request.expectedRevision !== draft.revision)
        throw new SubstraitAnalysisError('stale_document', 'Stale JOIN formula draft.');
      return replaceSelectedJoinConditions(session, { ...request, formula: draft.formula });
    });
    if (result) {
      onAccepted?.();
      onDraftChange(null);
    } else setError(copy.joinFormula.failed);
  };
  const editDisabled =
    disabled || busy || provider == null || analysis?.session.revision !== selected.revision;
  const openFormula = (conditions?: readonly DvtSubstraitJoinPredicateCondition[]) => {
    if (editDisabled) return;
    try {
      const formula =
        conditions == null
          ? (scope.formula ?? '')
          : describeJoinConditionFormula(selected, conditions);
      if (formula == null) {
        setError(copy.joinFormula.invalid);
        return;
      }
      setError(null);
      onDraftChange({ relationId: selected.relationId, revision: selected.revision, formula });
    } catch {
      setError(copy.joinFormula.invalid);
    }
  };
  const pairFormula =
    editDisabled || editBlocked || scope.formula == null
      ? undefined
      : {
          provider,
          fields: scope.fields,
          onChoose: (comparison: string) => {
            setError(null);
            onDraftChange({
              relationId: selected.relationId,
              revision: selected.revision,
              formula: `(${scope.formula}) AND (${comparison})`,
              startExpanded: true,
            });
          },
        };
  return (
    <CanvasJoinPredicateFormulaTemplate
      copy={copy.joinFormula}
      summary={selected.conditions == null ? scope.formula : null}
      editing={draft != null}
      busy={busy}
      editDisabled={editDisabled || editBlocked}
      saveDisabled={saveDisabled}
      error={stale ? copy.derivedOutput.stale : (error ?? diagnostic)}
      onEdit={() => openFormula()}
      onCancel={() => {
        setError(null);
        onDraftChange(null);
      }}
      onSubmit={() => void submit()}
      preview={
        result == null ? null : (
          <JoinPredicateSqlPreview compiled={result} inputs={sqlInputs} copy={copy.joinFormula} />
        )
      }
      editor={
        draft == null ? null : (
          <DerivedOutputFormulaEditor
            formula={draft.formula}
            startExpanded={draft.startExpanded}
            suggestions={suggestions}
            dragScope={{
              rootId: analysis?.session.rootId ?? '',
              revision: draft.revision,
              references: scope.references,
            }}
            copy={copy.derivedOutput}
            disabled={disabled || busy || stale}
            diagnostic={diagnostic ?? undefined}
            onInvalidDrop={() => setError(copy.joinFormula.invalid)}
            onChange={(formula) => {
              setError(null);
              onDraftChange({ ...draft, formula });
            }}
          />
        )
      }
    >
      {draft == null && error != null ? <p role="alert">{error}</p> : null}
      {children(openFormula, editDisabled, pairFormula)}
    </CanvasJoinPredicateFormulaTemplate>
  );
}
