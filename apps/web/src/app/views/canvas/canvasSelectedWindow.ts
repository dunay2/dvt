/** Map the shared ranking admission to available, scoped fields and the actual output. */
import { rankingNames } from './canvasMeasureFunctions';
import { windowBinding } from './canvasWindowBinding';
import { relationOutputField } from './canvasRelationOutputBindings';
import { selectedInputFields } from './canvasInputFieldLabels';
import type { SelectedRelationInput } from './useSelectedRelationInput';
import type { CanvasRelationalOperatorTool } from './relational-operator-form/OperatorTool';

export function windowTool(input: SelectedRelationInput): CanvasRelationalOperatorTool {
  const fields = selectedInputFields(input);
  const base = {
    id: 'window',
    active: input.intent === 'edit',
    fields,
    windowFunctions: rankingNames,
  } as const;
  if (!base.active) return { ...base, enabled: fields.length > 0, windowFunction: 'row_number' };
  const { target, schema } = input;
  const shape = windowBinding(target.plan, target.relation);
  const width = schema.fields.length;
  const measure = relationOutputField(target.relation, target.fields, width, width + 1);
  const result = {
    ...base,
    windowFunction: shape.name,
    alias: measure?.displayName,
    windowFieldId: measure?.fieldId,
  };
  if (shape.restriction) return { ...result, enabled: false, restriction: shape.restriction };
  const id = (ordinal: number) => fields.find((f) => f.ordinal === ordinal)?.fieldId;
  const fieldId = id(shape.ordinal);
  const partitionFieldIds = shape.partitions.map(id);
  if (!fieldId) return { ...result, enabled: false, restriction: 'windowOrder' };
  if (!partitionFieldIds.every((key): key is string => key != null))
    return { ...result, enabled: false, restriction: 'windowPartitions' };
  return { ...result, enabled: true, fieldId, partitionFieldIds, direction: shape.direction };
}
