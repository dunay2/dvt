export { windowTool } from './canvasSelectedWindow';
import { aggregateSelection } from './canvasAggregateSelection';
import { resolvePostgresSum } from '@dvt/postgres-projection';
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

function groupFields(keys: readonly number[], fieldAt: (ordinal: number) => string | undefined) {
  const ids = keys.map(fieldAt);
  if (!ids.every((id): id is string => id != null)) return;
  const [fieldId, ...additionalGroupFieldIds] = ids;
  if (fieldId) return { fieldId, additionalGroupFieldIds };
}

function aggregateDefaults(
  input: SelectedRelationInput,
  fields: ReturnType<typeof selectedInputFields>
) {
  const aggregate = editingAggregate(input);
  if (!aggregate) return {};
  const selection = aggregateSelection(input.target.plan, aggregate, input.schema.fields);
  if (!selection.editable) return { restriction: selection.restriction };
  return mapAggregateFields(input, fields, selection);
}

function mapAggregateFields(
  input: SelectedRelationInput,
  fields: ReturnType<typeof selectedInputFields>,
  selection: Extract<ReturnType<typeof aggregateSelection>, { editable: true }>
) {
  const { keys, measure } = selection;
  const fieldAt = (ordinal: number) => fields.find((field) => field.ordinal === ordinal)?.fieldId;
  const groups = groupFields(keys, fieldAt);
  const measureFieldId = measure.kind === 'sum' ? fieldAt(measure.ordinal) : undefined;
  if (!groups) return { restriction: 'groupingKeys' as const };
  if (measure.kind === 'sum' && !measureFieldId) return { restriction: 'groupingMeasure' as const };
  return {
    ...groups,
    measureFieldId,
    aggregateFunction: measure.kind,
    alias: relationOutputField(
      input.target.relation,
      input.target.fields,
      keys.length,
      keys.length + 1
    )?.displayName,
  };
}

export function aggregateTool(input: SelectedRelationInput): CanvasRelationalOperatorTool {
  const fields = selectedInputFields(input);
  const defaults = aggregateDefaults(input, fields);
  const measureFields: typeof fields = [];
  const excluded: typeof fields = [];
  for (const field of fields) {
    const binding = resolvePostgresSum(input.schema.fields[field.ordinal]!.type);
    (binding ? measureFields : excluded).push(field);
  }
  return {
    id: 'aggregate',
    active: input.intent === 'edit',
    enabled: fields.length > 0 && defaults.restriction == null,
    fields,
    measureFields,
    excludedMeasureFields: excluded,
    ...defaults,
  };
}
