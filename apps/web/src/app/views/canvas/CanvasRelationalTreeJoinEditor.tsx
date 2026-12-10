/**
Owned concern: compose selected JOIN properties without shape-specific inspection.
@baseline GH-3623: switching to functions must preserve the controlled comparison draft.
@decision Keep comparison and formula drafts in this owner; clear the comparison only after acceptance.
@consequence Cancel restores pending edits and both editors share the same relation command.
@version 1.0.0
 */
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import { DvtSubstraitJoinPredicateEditors } from './DvtSubstraitJoinPredicateEditors';
import { useSelectedJoin } from './useSelectedJoin';
import { CanvasJoinTypeProperties } from './CanvasJoinTypeProperties';
import { useState, type SetStateAction } from 'react';
import type { ConditionDraft } from './join-condition/conditionDraft';
import { hasPendingConditionDraft } from './SemanticWorkbenchJoinConditionEditor';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import styles from './CanvasRelationalTreeJoinEditor.module.css';
import {
  CanvasJoinPredicateFormula,
  type JoinPredicateFormulaDraft,
} from './CanvasJoinPredicateFormulaController';
import { useJoinDraftPending } from './join-condition/useJoinDraftPending';
import { CanvasUnconditionalJoinMessage } from './CanvasPendingJoinDiagnostics';

type ComparisonDraft = Readonly<{ revision: number; condition: ConditionDraft }>;
type Drafts = Readonly<Record<string, ComparisonDraft | null>>;

function updateComparison(
  current: Drafts,
  relationId: string,
  revision: number,
  update: SetStateAction<ConditionDraft | null>
): Drafts {
  const previous = current[relationId];
  const condition = typeof update === 'function' ? update(previous?.condition ?? null) : update;
  return {
    ...current,
    [relationId]:
      condition == null ? null : { revision: previous?.revision ?? revision, condition },
  };
}

function useComparisonDrafts(relationId: string | null) {
  const [drafts, setDrafts] = useState<Drafts>({});
  const current = relationId == null ? null : drafts[relationId];
  const pending = Object.values(drafts).some((draft) =>
    hasPendingConditionDraft(draft?.condition ?? null)
  );
  return { current, pending, setDrafts };
}

function comparisonIsStale(draft: ComparisonDraft | null | undefined, revision: number): boolean {
  return draft != null && draft.revision !== revision;
}

function formulaForRelation(draft: JoinPredicateFormulaDraft | null, relationId: string) {
  return draft?.relationId === relationId ? draft : null;
}

export function CanvasRelationalTreeJoinEditor({
  copy,
  onChange,
  onPendingConditionChange,
  selectedRelationId,
  disabled = false,
}: Readonly<{
  copy: CanvasRelationalTreeWorkbenchCopy;
  onChange: (draft: SubstraitDocument) => void;
  onPendingConditionChange?: (pending: boolean) => void;
  selectedRelationId: string | null;
  disabled?: boolean;
}>): JSX.Element | null {
  const selected = useSelectedJoin(selectedRelationId);
  const {
    current: comparisonDraft,
    pending: pendingComparisons,
    setDrafts,
  } = useComparisonDrafts(selectedRelationId);
  const [formulaDraft, setFormulaDraft] = useState<JoinPredicateFormulaDraft | null>(null);
  const language = useApplicationLanguageStore((state) => state.language);
  const semanticCopy = resolveCanvasSemanticEditorCopy(language);
  useJoinDraftPending(formulaDraft != null || pendingComparisons, onPendingConditionChange);
  if (selected == null) return null;
  const stale = comparisonIsStale(comparisonDraft, selected.revision);
  return (
    <div className={styles.editor}>
      {stale ? <p role="alert">{semanticCopy.derivedOutput.stale}</p> : null}
      <CanvasUnconditionalJoinMessage target={selected.target} />
      <CanvasJoinTypeProperties
        selected={selected}
        copy={copy}
        onChange={onChange}
        disabled={disabled || formulaDraft != null}
      />
      <CanvasJoinPredicateFormula
        selected={selected}
        draft={formulaForRelation(formulaDraft, selected.relationId)}
        onDraftChange={setFormulaDraft}
        onChange={onChange}
        disabled={disabled}
        editBlocked={stale || pendingComparisons}
        onAccepted={() => setDrafts((current) => ({ ...current, [selected.relationId]: null }))}
      >
        {(onEditFormula, formulaDisabled, pairFormula) => (
          <DvtSubstraitJoinPredicateEditors
            selected={selected}
            disabled={disabled}
            saveBlocked={stale}
            onEditFormula={onEditFormula}
            pairFormula={pairFormula}
            formulaDisabled={formulaDisabled || stale}
            onChange={onChange}
            draft={comparisonDraft?.condition ?? null}
            onDraftChange={(update) =>
              setDrafts((current) =>
                updateComparison(current, selected.relationId, selected.revision, update)
              )
            }
          />
        )}
      </CanvasJoinPredicateFormula>
    </div>
  );
}
