/** Bind interpreted output positions to the editor's FieldIds and provenance. */
import type {
  Expression,
  ProjectRel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { DvtSubstraitFieldBindingV1 } from '@dvt/contracts';
import { inspectPostgresFieldType } from '@dvt/postgres-projection';
import { isSchemaTypeNullable, type SchemaField } from '@dvt/substrait-analysis';

import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import {
  inspectProjectionExpression,
  type EditableProjectionExpression,
} from './canvasDvtSubstraitProjectionExpression';
import type { DvtSubstraitProjectionOutput } from './canvasDvtSubstraitProjectionModel';
import { projectionOperandLineageMatches } from './canvasProjectionOperandLineage';

type OutputRead = Readonly<{
  scope: Parameters<typeof inspectProjectionExpression>[0];
  project: ProjectRel;
  mapping: readonly number[];
  source: readonly DvtSubstraitFieldBindingV1[];
  target: readonly DvtSubstraitFieldBindingV1[];
  schema: readonly SchemaField[];
  requireDirectSourceFieldId: boolean;
}>;

function expressionAt(read: OutputRead, mapping: number): Expression | null {
  return mapping < read.source.length
    ? dvtSubstraitExpression.field(mapping)
    : (read.project.expressions[mapping - read.source.length] ?? null);
}

function readOutputLineage(
  target: DvtSubstraitFieldBindingV1,
  operands: readonly DvtSubstraitFieldBindingV1[],
  expression: EditableProjectionExpression,
  requireDirectSourceFieldId: boolean
): Partial<DvtSubstraitProjectionOutput> | null {
  if ('calculation' in expression) return { calculation: expression.calculation };
  const { operations } = expression;
  const labels = operations.length === 0 ? {} : { operations };
  if ('scalarExpression' in expression)
    return { scalarExpression: expression.scalarExpression, ...labels };
  const source = operands[expression.sourceOrdinal];
  if (source?.displayName == null) return null;
  if (!matchesSourceIdentity(target.sourceFieldId, source.fieldId, requireDirectSourceFieldId))
    return null;
  return { sourceFieldId: source.fieldId, sourceFieldName: source.displayName, ...labels };
}

function matchesSourceIdentity(
  persisted: string | undefined,
  expected: string,
  required: boolean
): boolean {
  return persisted == null ? !required : persisted === expected;
}

function hasMatchingOperands(
  read: OutputRead,
  target: DvtSubstraitFieldBindingV1,
  mapping: number
): boolean {
  if (target.operandFieldIds == null) return true;
  const expression = expressionAt(read, mapping);
  if (expression == null) return false;
  return projectionOperandLineageMatches(expression, target.operandFieldIds, (fieldId) => {
    if (fieldId === target.fieldId) return null;
    const field = read.target.find((candidate) => candidate.fieldId === fieldId);
    if (field != null) return expressionAt(read, read.mapping[field.outputOrdinal]!);
    const input = read.source.find((candidate) => candidate.fieldId === fieldId);
    return input == null ? null : dvtSubstraitExpression.field(input.outputOrdinal);
  });
}

function readOutput(
  read: OutputRead,
  outputOrdinal: number,
  expression: EditableProjectionExpression
): DvtSubstraitProjectionOutput | null {
  const target = read.target[outputOrdinal]!;
  const field = read.schema[outputOrdinal]!;
  const dataType = inspectPostgresFieldType(field.type);
  if (dataType == null || !hasMatchingOperands(read, target, read.mapping[outputOrdinal]!))
    return null;
  const lineage = readOutputLineage(
    target,
    read.source,
    expression,
    read.requireDirectSourceFieldId
  );
  if (lineage == null) return null;
  return {
    ...lineage,
    fieldId: target.fieldId,
    name: target.displayName!,
    dataType,
    nullable: isSchemaTypeNullable(field.type),
    outputOrdinal,
    ...(target.description == null ? {} : { description: target.description }),
    ...(target.operandFieldIds == null ? {} : { operandFieldIds: target.operandFieldIds }),
  };
}

export function inspectProjectionOutputs(read: OutputRead): DvtSubstraitProjectionOutput[] | null {
  const expressions = read.project.expressions.map((expression) =>
    inspectProjectionExpression(read.scope, expression)
  );
  const usedExpressions = new Set<number>();
  const outputs: DvtSubstraitProjectionOutput[] = [];
  for (const [ordinal, mapping] of read.mapping.entries()) {
    const index = mapping - read.source.length;
    const expression = index < 0 ? { sourceOrdinal: mapping, operations: [] } : expressions[index];
    if (expression == null) return null;
    const output = readOutput(read, ordinal, expression);
    if (output == null) return null;
    if (index >= 0) usedExpressions.add(index);
    outputs.push(output);
  }
  return usedExpressions.size === expressions.length ? outputs : null;
}
