/** Apply one scalar function and persist its FieldId dependencies in a candidate. */
import { clone } from '@bufbuild/protobuf';
import {
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { DvtSemanticFieldNameV1Schema } from '@dvt/contracts';

import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import { buildDvtSubstraitScalarFunction } from './canvasDvtSubstraitScalarFunction';
import { inspectDvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjectionInspection';
import type {
  DvtSubstraitProjectionDraft,
  DvtSubstraitProjectionOutput,
  DvtSubstraitProjectionSemantics,
} from './canvasDvtSubstraitProjectionModel';
import { cloneProjectionRoot } from './canvasDvtSubstraitProjectionStructure';
import { retainProjectionExtensions } from './canvasDvtSubstraitProjectionExtensions';

type Edit = NonNullable<ReturnType<typeof cloneProjectionRoot>>;

type FunctionRequest = Readonly<{
  fieldId: string;
  capabilityId: string;
  alias: string;
  provider: string;
}> &
  (
    | Readonly<{
        operandFieldIds: readonly [string, ...string[]];
        dataTypes: readonly string[];
        dataType?: never;
      }>
    | Readonly<{ dataType: string; operandFieldIds?: never; dataTypes?: never }>
  );

function hasAvailableAlias(
  projection: DvtSubstraitProjectionSemantics,
  output: DvtSubstraitProjectionOutput,
  alias: string
): boolean {
  return (
    DvtSemanticFieldNameV1Schema.safeParse(alias).success &&
    !projection.outputs.some((field) => field.fieldId !== output.fieldId && field.name === alias) &&
    !projection.inputFields.some(
      (field) => field.name === alias && field.name !== output.sourceFieldName
    )
  );
}

function expressionForOutput(
  edit: Edit,
  inputCount: number,
  output: DvtSubstraitProjectionOutput
): Expression {
  const mapping = edit.mapping[output.outputOrdinal]!;
  return mapping < inputCount
    ? dvtSubstraitExpression.field(mapping)
    : clone(ExpressionSchema, edit.project.expressions[mapping - inputCount]!);
}

function replaceOutput(
  edit: Edit,
  inputCount: number,
  ordinal: number,
  expression: Expression
): void {
  const mapping = edit.mapping[ordinal]!;
  const references = edit.mapping.filter((current) => current === mapping).length;
  if (mapping < inputCount || references > 1) {
    edit.project.expressions.push(expression);
    edit.mapping[ordinal] = inputCount + edit.project.expressions.length - 1;
  } else edit.project.expressions[mapping - inputCount] = expression;
}

function replaceOutputBinding(
  draft: DvtSubstraitProjectionDraft,
  args: FunctionRequest,
  operands: readonly string[]
): DvtSubstraitProjectionDraft['sidecar'] {
  return {
    ...draft.sidecar,
    fields: draft.sidecar.fields.map((field) => {
      if (field.fieldId !== args.fieldId) return field;
      const {
        sourceFieldId: _sourceFieldId,
        operandFieldIds: _operandFieldIds,
        ...identity
      } = field;
      return {
        ...identity,
        displayName: args.alias,
        ...(operands.length > 1 ? { operandFieldIds: [...operands] } : {}),
      };
    }),
  };
}

function functionOutputs(projection: DvtSubstraitProjectionSemantics, args: FunctionRequest) {
  if (args.provider !== projection.source.sourceRef.connectionRef.provider) return null;
  const outputById = new Map(projection.outputs.map((output) => [output.fieldId, output]));
  const output = outputById.get(args.fieldId);
  if (output == null || !hasAvailableAlias(projection, output, args.alias)) return null;
  const ids = args.operandFieldIds ?? [args.fieldId];
  if (new Set(ids).size !== ids.length) return null;
  const operands = ids.map((id) => outputById.get(id)).filter((field) => field != null);
  return operands.length === ids.length
    ? { output, operands, inputCount: projection.inputFields.length }
    : null;
}

function buildOutputFunction(
  edit: Edit,
  { operands, inputCount }: NonNullable<ReturnType<typeof functionOutputs>>,
  args: FunctionRequest
): Expression | null {
  return buildDvtSubstraitScalarFunction({
    plan: edit.plan,
    capabilityId: args.capabilityId,
    provider: args.provider,
    dataTypes: operands.map(({ dataType }) => dataType),
    operands: operands.map((operand) => expressionForOutput(edit, inputCount, operand)),
  });
}

export function applyDvtSubstraitProjectionFunction(
  draft: DvtSubstraitProjectionDraft,
  args: FunctionRequest
): DvtSubstraitProjectionDraft {
  const inspection = inspectDvtSubstraitProjectionDraft(draft);
  if (!inspection.ok) return draft;
  const target = functionOutputs(inspection.projection, args);
  const edit = cloneProjectionRoot(draft.plan);
  if (target == null || edit == null) return draft;
  const expression = buildOutputFunction(edit, target, args);
  if (expression == null) return draft;
  replaceOutput(edit, target.inputCount, target.output.outputOrdinal, expression);
  edit.root.names[target.output.outputOrdinal] = args.alias;
  retainProjectionExtensions(edit.plan, edit.root.input);
  const next = {
    plan: edit.plan,
    sidecar: replaceOutputBinding(
      draft,
      args,
      target.operands.map((operand) => operand.fieldId)
    ),
  };
  return inspectDvtSubstraitProjectionDraft(next).ok ? next : draft;
}
