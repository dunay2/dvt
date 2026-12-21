import type {
  AggregateRel,
  Expression_WindowFunction,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { aggregateGrouping } from '@dvt/substrait-analysis';
import { windowSelection, selectedWindow } from './canvasSelectedWindow';
import { countFunction, sumFunction } from './canvasMeasureFunctions';
import { sumOverload } from '@dvt/postgres-projection';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
/** Presentation of selected aggregate/window messages; inputs come from shared analysis. */
import type { SelectedRelationInput } from './useSelectedRelationInput';
import type { CanvasRelationalOperatorTool } from './relational-operator-form/OperatorTool';
import { selectedInputFields } from './canvasInputFieldLabels';
export { selectedInputFields } from './canvasInputFieldLabels';
import { relationOutputField } from './canvasRelationOutputBindings';

function aggregateSelection(input: SelectedRelationInput, aggregate: AggregateRel | null) {
  if (!aggregate) return { ordinal: null, measureOrdinal: null, isSum: false, editable: false };
  const ordinal = dvtSubstraitExpression.fieldOrdinal(aggregate.groupingExpressions[0]);
  const isSum = sumFunction.matches(input.target.plan, aggregate);
  const measureOrdinal = measureOperand(aggregate);
  const supported =
    countFunction.matches(input.target.plan, aggregate) || (isSum && measureOrdinal != null);
  const editable =
    aggregateGrouping(aggregate) === 'single' &&
    aggregate.groupingExpressions.length === 1 &&
    aggregate.measures.length === 1 &&
    supported &&
    ordinal != null;
  return { ordinal, measureOrdinal, isSum, editable };
}

function editingAggregate(input: SelectedRelationInput) {
  const message = input.target.relation.relType;
  return input.intent === 'edit' && message.case === 'aggregate' ? message.value : null;
}

function measureOperand(aggregate: AggregateRel) {
  const operand = aggregate.measures[0]?.measure?.arguments[0]?.argType;
  return operand?.case === 'value' ? dvtSubstraitExpression.fieldOrdinal(operand.value) : null;
}

function measureAlias(
  input: SelectedRelationInput,
  measure: AggregateRel | Expression_WindowFunction | null,
  offset: number
) {
  if (measure == null) return undefined;
  return relationOutputField(input.target.relation, input.target.fields, offset, offset + 1)
    ?.displayName;
}

export function aggregateTool(input: SelectedRelationInput): CanvasRelationalOperatorTool {
  const fields = selectedInputFields(input);
  const aggregate = editingAggregate(input);
  const { ordinal, measureOrdinal, isSum, editable } = aggregateSelection(input, aggregate);
  return {
    id: 'aggregate',
    active: input.intent === 'edit',
    fields,
    aggregateFunction: isSum ? 'sum' : 'count',
    measureFields: fields.filter(
      (field) => sumOverload(input.schema.fields[field.ordinal]!.type) != null
    ),
    measureFieldId: fields.find((field) => field.ordinal === measureOrdinal)?.fieldId,
    enabled: fields.length > 0 && (input.intent === 'insert' || editable),
    fieldId: fields.find((field) => field.ordinal === ordinal)?.fieldId,
    alias: measureAlias(input, aggregate, 1),
  };
}

export function windowTool(input: SelectedRelationInput): CanvasRelationalOperatorTool {
  const fields = selectedInputFields(input);
  const { window, single } = selectedWindow(input);
  const { ordinal, partitions, editable } = windowSelection(input, window, fields);
  return {
    id: 'window',
    active: input.intent === 'edit',
    fields,
    enabled: fields.length > 0 && (input.intent === 'insert' || (single && editable)),
    fieldId: fields.find((field) => field.ordinal === ordinal)?.fieldId,
    partitionFieldIds: partitions.flatMap((field) => (field == null ? [] : [field.fieldId])),
    alias: measureAlias(input, window, input.schema.fields.length),
  };
}
