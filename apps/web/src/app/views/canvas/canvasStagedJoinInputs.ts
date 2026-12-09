/** Describe both operands when a JOIN needs the author to choose its predicate. */
import { postgresEqualityComparisonKey } from '@dvt/postgres-projection';
import { haveComparableTypes } from './canvasComparableTypes';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import type { readCanvasCompositionOperand } from './canvasCompositionOperands';
import {
  resolveCanvasCompositionInput,
  type CanvasCompositionConnection,
} from './canvasCompositionConnection';
import { derivedOutputDataType } from './canvasDerivedOutputExpression';

type ConnectionIssue = Extract<CanvasCompositionConnection, { state: 'unavailable' }>['reason'];
export type CanvasStagedJoinField = Readonly<{
  id: string;
  name: string;
  dataType: string | null;
}>;

export type CanvasStagedJoinBlocker = Readonly<{
  reason: ConnectionIssue | 'incompatible-fields' | 'choose-join-fields' | 'invalid-inputs';
  inputSummaries?: readonly string[];
  inputFields?: readonly (readonly CanvasStagedJoinField[])[];
}>;

function describeOperandTypes(
  { root, schema }: ReturnType<typeof readCanvasCompositionOperand>,
  inputs: readonly CanvasDvtCompositionInput[]
) {
  const physical = resolveCanvasCompositionInput(root.binding, inputs);
  const catalogTypes = new Map(physical?.fields.map((field) => [field.name, field.dataType]));
  const fields: CanvasStagedJoinField[] = root.fields
    .filter((field) => field.parentFieldId == null)
    .map((field) => ({
      id: field.fieldId,
      name: field.displayName ?? field.fieldId,
      dataType:
        catalogTypes.get(field.displayName ?? '') ??
        derivedOutputDataType(schema[field.outputOrdinal]!.type),
    }));
  const types = new Set(fields.map((field) => field.dataType));
  const summary = [root.binding.displayName, ...types].filter(Boolean).join(' · ');
  return { fields, summary };
}

export function unmatchedJoinInputs(
  operands: readonly ReturnType<typeof readCanvasCompositionOperand>[],
  inputs: readonly CanvasDvtCompositionInput[]
): CanvasStagedJoinBlocker {
  const details = operands.map((operand) => describeOperandTypes(operand, inputs));
  const fields = details.map((operand) => operand.fields);
  const types = operands.map(({ schema }) =>
    schema.map(({ type }) => postgresEqualityComparisonKey(type))
  );
  return {
    reason: haveComparableTypes(types[0]!, types[1]!)
      ? 'choose-join-fields'
      : 'incompatible-fields',
    inputSummaries: details.map(({ summary }) => summary),
    inputFields: fields.every((side) => side.length > 0) ? fields : undefined,
  };
}
