/** Discover all JOIN fields before checking whether a pair can be edited. */
import type { JoinInputField, SelectedJoin } from '../canvasSelectedJoin';
import { derivedOutputDataType } from '../canvasDerivedOutputExpression';
import type { joinPredicateFormulaFields } from '../canvasJoinPredicateFormula';
import { postgresCastTypeName } from '@dvt/postgres-projection';
import { evaluateSubstraitExpression, SubstraitAnalysisError } from '@dvt/substrait-analysis';
import { dvtSubstraitExpression } from '../canvasDvtSubstraitExpression';
import { JoinPairFields } from './JoinPairFields';
import { joinPairChoices } from './joinPairConversion';
import { useJoinConditionCopy } from './copy';

function conditionFieldOrdinals(selected: SelectedJoin): ReadonlySet<number> {
  const ordinals = new Set<number>();
  const { relType } = selected.target.relation;
  if (relType.case !== 'join' || relType.value.expression == null) return ordinals;
  try {
    evaluateSubstraitExpression(relType.value.expression, (expression) => {
      const ordinal = dvtSubstraitExpression.fieldOrdinal(expression);
      if (ordinal != null) ordinals.add(ordinal);
    });
  } catch (error) {
    if (!(error instanceof SubstraitAnalysisError)) throw error;
    ordinals.clear();
  }
  return ordinals;
}

type Props = Readonly<{
  selected: SelectedJoin;
  disabled: boolean;
  pending: boolean;
  onCompare: (left: JoinInputField, right: JoinInputField) => boolean;
  formula?: Readonly<{
    provider?: string;
    fields: ReturnType<typeof joinPredicateFormulaFields>;
    onChoose: (formula: string) => void;
  }>;
}>;

export function CanvasConfiguredJoinPairs({
  selected,
  disabled,
  pending,
  onCompare,
  formula,
}: Props) {
  const { pairing } = useJoinConditionCopy();
  const ordinals = conditionFieldOrdinals(selected);
  const fields = selected.inputFields
    .map((field) => ({
      ...field,
      inCondition: ordinals.has(field.ordinal),
      dataType:
        postgresCastTypeName(field.type) ??
        derivedOutputDataType(field.type) ??
        field.type.kind.case ??
        pairing.unknownType,
    }))
    .toSorted((left, right) => Number(right.inCondition) - Number(left.inCondition));
  const formulaField = (field: JoinInputField) =>
    formula?.fields.find(({ ordinal }) => ordinal === field.ordinal);
  return (
    <JoinPairFields
      copy={pairing}
      fields={fields}
      inputIds={[selected.inputs[0]!.relationId, selected.inputs[1]!.relationId]}
      revision={selected.revision}
      disabled={disabled}
      onChoose={formula?.onChoose}
      onPair={(left, right) => {
        if (pending) return pairing.pending;
        if (onCompare(left, right)) return;
        const choices = joinPairChoices(formulaField(left), formulaField(right), formula?.provider);
        return {
          message: choices.some((choice) => choice.side == null)
            ? ''
            : pairing.incompatible(
                `${left.label} (${left.dataType})`,
                `${right.label} (${right.dataType})`
              ),
          choices,
        };
      }}
    />
  );
}
