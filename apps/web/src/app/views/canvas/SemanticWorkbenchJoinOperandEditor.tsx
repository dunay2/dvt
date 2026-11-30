import type { DvtSubstraitJoinDataType } from '@dvt/postgres-projection';
import type { JoinConditionCopy } from './join-condition/copy';
import { selectStyle } from './join-condition/operandStyles';
import {
  defaultSemanticWorkbenchJoinLiteralValue,
  type SemanticWorkbenchJoinOperandDraft,
  type SemanticWorkbenchJoinFieldOption,
} from './join-condition/operandDraft';
export function SemanticWorkbenchJoinOperandEditor(props: {
  side: 'left' | 'right';
  copy: JoinConditionCopy;
  operand: SemanticWorkbenchJoinOperandDraft;
  dataType: DvtSubstraitJoinDataType;
  fields: readonly SemanticWorkbenchJoinFieldOption[];
  onChange: (operand: SemanticWorkbenchJoinOperandDraft) => void;
}) {
  const labels = props.copy[props.side];
  const slotSide = props.side === 'left' ? 'izquierdo' : 'derecho';
  return (
    <div data-slot={`semantic-workbench-join-${slotSide}-operand`} style={{ marginTop: 9 }}>
      <div style={{ color: '#94a3b8', fontSize: 9, fontWeight: 700 }}>{labels.title}</div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '86px minmax(0, 1fr)',
          gap: 6,
          marginTop: 5,
        }}
      >
        <select
          data-join-operand={props.side}
          aria-label={labels.kind}
          value={props.operand.kind}
          onChange={(event) =>
            props.onChange({
              ...props.operand,
              kind: event.currentTarget.value as 'field' | 'literal',
              rawValue:
                event.currentTarget.value === 'literal' && props.operand.rawValue.length === 0
                  ? defaultSemanticWorkbenchJoinLiteralValue(props.dataType)
                  : props.operand.rawValue,
            })
          }
          style={selectStyle}
        >
          <option value="field">{props.copy.field}</option>
          <option value="literal">{props.copy.value}</option>
        </select>
        {props.operand.kind === 'field' ? (
          <select
            aria-label={labels.field}
            value={props.operand.fieldId}
            onChange={(event) =>
              props.onChange({ ...props.operand, fieldId: event.currentTarget.value })
            }
            style={selectStyle}
          >
            {props.fields.map((option) => (
              <option key={option.fieldId} value={option.fieldId}>
                {option.label}
              </option>
            ))}
          </select>
        ) : (
          <input
            aria-label={labels.value}
            title={props.copy.literalHint(props.dataType)}
            value={props.operand.rawValue}
            onChange={(event) =>
              props.onChange({ ...props.operand, rawValue: event.currentTarget.value })
            }
            placeholder={`${props.copy.value} · ${props.dataType}`}
            style={selectStyle}
          />
        )}
      </div>
    </div>
  );
}
