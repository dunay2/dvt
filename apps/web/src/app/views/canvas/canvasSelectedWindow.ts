/** Map a saved window to the fields supported by the row-number editor. */
import type { Expression_WindowFunction } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { rowNumberFunction } from './canvasMeasureFunctions';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import type { SelectedRelationInput } from './useSelectedRelationInput';
import type { selectedInputFields } from './canvasInputFieldLabels';
export function windowSelection(
  input: SelectedRelationInput,
  window: Expression_WindowFunction | null,
  fields: ReturnType<typeof selectedInputFields>
) {
  if (!window) return { ordinal: null, partitions: [], editable: false };
  const ordinal = dvtSubstraitExpression.fieldOrdinal(window.sorts[0]?.expr);
  const partitions = window.partitions.map((expression) =>
    fields.find((field) => field.ordinal === dvtSubstraitExpression.fieldOrdinal(expression))
  );
  const editable =
    window.sorts.length === 1 &&
    partitions.every((field) => field != null) &&
    ordinal != null &&
    rowNumberFunction.matches(input.target.plan, window);
  return { ordinal, partitions, editable };
}

export function selectedWindow(input: SelectedRelationInput) {
  const message = input.target.relation.relType;
  if (input.intent !== 'edit' || message.case !== 'project') return { window: null, single: false };
  const project = message.value;
  const expression = project.expressions[0]?.rexType;
  const window = expression?.case === 'windowFunction' ? expression.value : null;

  return { window, single: project.expressions.length === 1 };
}
