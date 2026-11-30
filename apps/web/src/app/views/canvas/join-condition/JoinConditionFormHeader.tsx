/** Edit the type and conjunction shared by both condition operands. */
import { X } from 'lucide-react';
import type { DvtSubstraitJoinDataType } from '@dvt/postgres-projection';
import { Button } from '../../../components/ui/button';
import {
  DVT_SUBSTRAIT_JOIN_CONDITION_COMBINATIONS,
  type DvtSubstraitJoinConditionCombination,
} from '../canvasDvtSubstraitJoinCondition';
import {
  changeConditionDataType,
  type ConditionDraft,
  type ConditionFieldOption,
} from './conditionDraft';
import type { JoinConditionCopy } from './copy';
import styles from './JoinConditionForm.module.css';

export type JoinConditionFormHeaderProps = Readonly<{
  copy: JoinConditionCopy;
  draft: ConditionDraft;
  fields: readonly ConditionFieldOption[];
  onChange: (draft: ConditionDraft) => void;
  onClose: () => void;
}>;

export function JoinConditionFormHeader({
  copy,
  draft,
  fields,
  onChange,
  onClose,
}: JoinConditionFormHeaderProps) {
  const dataTypes = [...new Set(fields.map((field) => field.dataType))];
  return (
    <div className={styles.header}>
      <span className={styles.title}>
        {draft.conditionKey == null ? copy.createTitle : copy.edit}
      </span>
      <select
        aria-label={copy.connector}
        hidden={!draft.combinationEditable}
        value={draft.combination}
        disabled={!draft.combinationEditable}
        className={styles.select}
        onChange={(event) =>
          onChange({
            ...draft,
            combination: event.currentTarget.value as DvtSubstraitJoinConditionCombination,
          })
        }
      >
        {DVT_SUBSTRAIT_JOIN_CONDITION_COMBINATIONS.map((value) => (
          <option key={value} value={value}>
            {value.toUpperCase()}
          </option>
        ))}
      </select>
      <label className={styles.dataType}>
        {copy.type}
        <select
          aria-label={copy.dataType}
          value={draft.dataType}
          className={styles.select}
          onChange={(event) =>
            onChange(
              changeConditionDataType(
                fields,
                draft,
                event.currentTarget.value as DvtSubstraitJoinDataType
              )
            )
          }
        >
          {dataTypes.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>
      <Button
        size="icon"
        variant="ghost"
        aria-label={copy.close}
        title={copy.close}
        onClick={onClose}
      >
        <X size={12} aria-hidden />
      </Button>
    </div>
  );
}
