import type {
  AggregateRel,
  Expression_WindowFunction,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { windowSelection, selectedWindow } from './canvasSelectedWindow';
import { aggregateSelection } from './canvasAggregateSelection';
import { sumOverload } from '@dvt/postgres-projection';
/** Presentation of selected aggregate/window messages; inputs come from shared analysis. */
import type { SelectedRelationInput } from './useSelectedRelationInput';
import type { CanvasRelationalOperatorTool } from './relational-operator-form/OperatorTool';
import { selectedInputFields } from './canvasInputFieldLabels';
export { selectedInputFields } from './canvasInputFieldLabels';
import { relationOutputField } from './canvasRelationOutputBindings';

function editingAggregate(input: SelectedRelationInput) {
  const message = input.target.relation.relType;
  return input.intent === 'edit' && message.case === 'aggregate' ? message.value : null;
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
  const { ordinal, measureOrdinal, isSum, editable } = aggregateSelection(
    input.target.plan,
    aggregate
  );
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
