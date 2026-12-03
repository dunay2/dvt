/**
Owned concern: compose canonical condition presentation with a controlled, discardable edit.
@baseline GH-3623: formula handoff consumes the same current typed comparison as Save.
@decision Inject the optional formula action; keep command execution outside this form.
@consequence Existing consumers keep simple editing without a second semantic implementation.
@version 1.0.0
 */
import { Plus } from 'lucide-react';
import { useMemo, useRef, type Dispatch, type SetStateAction, type ReactNode } from 'react';
import { Button } from '../../components/ui/button';
import {
  dvtSubstraitJoinConditionKey,
  type DvtSubstraitJoinPredicateCondition,
} from './canvasDvtSubstraitJoinCondition';
import {
  dvtSubstraitJoinOperandKey,
  type DvtSubstraitJoinPredicateOperand,
} from './canvasDvtSubstraitJoinOperand';
import { joinConditionRows } from './join-condition/conditionRows';
import {
  conditionFromDraft,
  editConditionDraft,
  newConditionDraft,
  type ConditionDraft,
  type ConditionFieldOption,
  type Comparison,
  type ComparisonRow,
} from './join-condition/conditionDraft';
import { JoinConditionForm } from './join-condition/JoinConditionForm';
import { JoinConditionList } from './join-condition/JoinConditionList';
import { JoinPairFields } from './join-condition/JoinPairFields';
import { useJoinConditionCopy, type JoinConditionCopy } from './join-condition/copy';
import styles from './SemanticWorkbenchJoinConditionEditor.module.css';

type ConditionEdit = Readonly<{
  conditionKey: string | null;
  condition: Comparison | null;
  groupWithPrevious: boolean;
}>;
type Props = Readonly<{
  saveBlocked?: boolean;
  renderFormulaAction?: (edit: ConditionEdit) => ReactNode;
  renderExpression?: (
    edit: ConditionEdit | null,
    onSelect: (index: number, operand?: 'left' | 'right') => void
  ) => ReactNode;
  draft: ConditionDraft | null;
  onDraftChange: Dispatch<SetStateAction<ConditionDraft | null>>;
  fields: readonly ConditionFieldOption[];
  pairScope: Readonly<{ inputIds: readonly [string, string]; revision: number }>;
  conditions: readonly DvtSubstraitJoinPredicateCondition[];
  onAdd: (condition: Comparison, groupWithPrevious: boolean) => Promise<boolean>;
  onUpdate: (key: string, condition: Comparison) => Promise<boolean>;
  onRemove: (key: string) => Promise<boolean>;
}>;
const operandKey = (operand: DvtSubstraitJoinPredicateOperand) =>
  dvtSubstraitJoinOperandKey(operand, (field) => field.sourceFieldId);

export function hasPendingConditionDraft(draft: ConditionDraft | null): boolean {
  const condition = conditionFromDraft(draft);
  return (
    draft != null &&
    (condition == null ||
      draft.conditionKey == null ||
      dvtSubstraitJoinConditionKey(condition, operandKey) !== draft.conditionKey)
  );
}

async function saveCondition(props: Props, condition: Comparison | null): Promise<void> {
  const { draft } = props;
  if (draft == null || condition == null) return;
  const saved =
    draft.conditionKey == null
      ? await props.onAdd(condition, draft.groupWithPrevious)
      : await props.onUpdate(draft.conditionKey, condition);
  if (saved) props.onDraftChange((current) => (current === draft ? null : current));
}

async function removeCondition(props: Props, key: string): Promise<void> {
  if (await props.onRemove(key)) {
    props.onDraftChange((current) => (current?.conditionKey === key ? null : current));
  }
}

function focusConditionPart(editor: HTMLDivElement | null, operand?: 'left' | 'right'): void {
  const selector =
    operand == null
      ? '[data-slot="join-condition-comparator"]'
      : '[data-join-operand="' + operand + '"]';
  editor?.querySelector<HTMLSelectElement>(selector)?.focus({ preventScroll: true });
}

function selectConditionRow(
  row: ComparisonRow | undefined,
  draft: ConditionDraft | null,
  edit: (row: ComparisonRow) => void
): boolean {
  if (!row) return false;
  if (row.conditionKey === draft?.conditionKey) return true;
  if (hasPendingConditionDraft(draft)) return false;
  edit(row);
  return true;
}

function renderConditionForm(
  props: Props,
  copy: JoinConditionCopy,
  editRequest: ConditionEdit | null
) {
  const { draft } = props;
  if (!draft || !editRequest) return null;
  return (
    <JoinConditionForm
      copy={copy}
      draft={draft}
      fields={props.fields}
      hasConditions={props.conditions.length > 0}
      canApply={editRequest.condition != null && !props.saveBlocked}
      formulaAction={props.renderFormulaAction?.(editRequest)}
      onChange={props.onDraftChange}
      onClose={() => props.onDraftChange(null)}
      onSave={() => {
        void saveCondition(props, editRequest.condition);
      }}
    />
  );
}

export function SemanticWorkbenchJoinConditionEditor(props: Props) {
  const { draft, onDraftChange: setDraft } = props;
  const copy = useJoinConditionCopy();
  const editorRef = useRef<HTMLDivElement>(null);
  const rows = useMemo(
    () => joinConditionRows(props.conditions, props.fields),
    [props.conditions, props.fields]
  );
  const condition = conditionFromDraft(draft);
  const edit = (row: ComparisonRow) => setDraft(editConditionDraft(props.fields, row));
  const editRequest =
    draft == null
      ? null
      : { conditionKey: draft.conditionKey, condition, groupWithPrevious: draft.groupWithPrevious };
  const selectOperand = (index: number, operand?: 'left' | 'right'): void => {
    const row = rows.filter((item) => item.kind === 'comparison')[index];
    if (selectConditionRow(row, draft, edit))
      requestAnimationFrame(() => focusConditionPart(editorRef.current, operand));
  };
  return (
    <div className={props.renderExpression == null ? undefined : styles.editor}>
      {props.renderExpression?.(editRequest, selectOperand)}
      <div
        ref={editorRef}
        data-slot="semantic-workbench-join-condition-list"
        className={styles.conditionList}
      >
        <div className={styles.header}>
          <span className={styles.heading}>{copy.heading}</span>
        </div>
        <JoinPairFields
          {...props.pairScope}
          copy={copy.pairing}
          fields={props.fields}
          disabled={props.saveBlocked}
          onPair={(left, right) => {
            if (hasPendingConditionDraft(draft)) return copy.pairing.pending;
            if (left.dataType !== right.dataType)
              return copy.pairing.incompatible(
                `${left.label} (${left.dataType})`,
                `${right.label} (${right.dataType})`
              );
            setDraft(newConditionDraft([left, right]));
          }}
        />
        <JoinConditionList
          copy={copy}
          rows={rows}
          activeKey={draft?.conditionKey ?? null}
          onEdit={edit}
          onRemove={(key) => {
            void removeCondition(props, key);
          }}
        />
        {renderConditionForm(props, copy, editRequest)}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={copy.add}
          disabled={hasPendingConditionDraft(draft)}
          onClick={() => setDraft(newConditionDraft(props.fields))}
        >
          <Plus size={13} aria-hidden />
          {copy.add}
        </Button>
      </div>
    </div>
  );
}
