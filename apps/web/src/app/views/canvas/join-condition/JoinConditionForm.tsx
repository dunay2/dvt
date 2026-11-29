/**
Owned concern: present a controlled condition form using one operand component for both ports.
@baseline GH-3623: functions must remain reachable from the comparison editor.
@decision Render an injected action without owning drafts, compilation or persistence.
@consequence Formula and simple modes share their owner and authorization fences.
@version 1.0.0
 */
import { Braces } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '../../../components/ui/button';
import { SemanticWorkbenchJoinOperandEditor } from '../SemanticWorkbenchJoinOperandEditor';
import {
  DVT_SUBSTRAIT_JOIN_PREDICATE_OPERATORS,
  isDvtSubstraitJoinNullOperator,
  type DvtSubstraitJoinPredicateOperator,
} from '../canvasDvtSubstraitJoinCondition';
import { COMPARISON_LABEL } from './conditionRows';
import {
  JoinConditionFormHeader,
  type JoinConditionFormHeaderProps,
} from './JoinConditionFormHeader';
import styles from './JoinConditionForm.module.css';

export function JoinConditionForm({
  copy,
  draft,
  fields,
  hasConditions,
  canApply,
  onChange,
  onClose,
  onSave,
  formulaAction,
}: JoinConditionFormHeaderProps &
  Readonly<{
    hasConditions: boolean;
    canApply: boolean;
    onSave: () => void;
    formulaAction?: ReactNode;
  }>) {
  const fieldOptions = fields.filter((field) => field.dataType === draft.dataType);
  return (
    <div
      data-slot="semantic-workbench-join-condition-editor"
      className={styles.form}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <JoinConditionFormHeader
        copy={copy}
        draft={draft}
        fields={fields}
        onChange={onChange}
        onClose={onClose}
      />
      <div className={styles.operands}>
        <SemanticWorkbenchJoinOperandEditor
          side="left"
          copy={copy}
          operand={draft.left}
          dataType={draft.dataType}
          fields={fieldOptions}
          onChange={(left) => onChange({ ...draft, left })}
        />
        <label className={styles.comparison}>
          {copy.comparison}
          <select
            data-slot="join-condition-comparator"
            aria-label={copy.comparator}
            value={draft.operator}
            className={styles.select}
            onChange={(event) =>
              onChange({
                ...draft,
                operator: event.currentTarget.value as DvtSubstraitJoinPredicateOperator,
              })
            }
          >
            {DVT_SUBSTRAIT_JOIN_PREDICATE_OPERATORS.map((operator) => (
              <option key={operator} value={operator}>
                {COMPARISON_LABEL[operator]}
              </option>
            ))}
          </select>
        </label>
        {isDvtSubstraitJoinNullOperator(draft.operator) ? null : (
          <SemanticWorkbenchJoinOperandEditor
            side="right"
            copy={copy}
            operand={draft.right}
            dataType={draft.dataType}
            fields={fieldOptions}
            onChange={(right) => onChange({ ...draft, right })}
          />
        )}
      </div>
      {draft.conditionKey != null || !hasConditions ? null : (
        <Button
          type="button"
          variant="outline"
          className={styles.groupAction}
          aria-pressed={draft.groupWithPrevious}
          title={copy.groupHint}
          onClick={() => onChange({ ...draft, groupWithPrevious: !draft.groupWithPrevious })}
        >
          <Braces size={12} aria-hidden />
          {copy.group}
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        data-slot="join-condition-save"
        className={styles.saveAction}
        disabled={!canApply}
        onClick={onSave}
      >
        {draft.conditionKey == null ? copy.add : copy.save}
      </Button>
      {formulaAction}
    </div>
  );
}
