/** Resolve reusable operands and build scalar chains for the canonical Transform command. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { inspectPostgresFieldType as derivedOutputDataType } from '@dvt/postgres-projection';
import { SubstraitAnalysisError } from '@dvt/substrait-analysis';
import { buildDvtSubstraitScalarFunction } from './canvasDvtSubstraitScalarFunction';
export type DvtSubstraitOutputExpressionCandidate =
  | Readonly<{ kind: 'field-ref'; inputFieldId: string }>
  | Readonly<{ kind: 'string-literal'; value: string }>
  | Readonly<{ kind: 'timestamp-literal'; value: string }>
  | Readonly<{
      kind: 'scalar-function';
      operandFieldIds: readonly [string, ...string[]];
      capabilityId: string;
    }>
  | Readonly<{ kind: 'row-number'; orderFieldId: string }>;

/** Capability labels for admitted scalar operands; do not alter their semantic types. */
export { derivedOutputDataType };

export function rootFields<T extends Readonly<{ parentFieldId?: string; outputOrdinal: number }>>(
  fields: readonly T[]
): readonly T[] {
  return fields
    .filter((field) => field.parentFieldId == null)
    .sort((left, right) => left.outputOrdinal - right.outputOrdinal);
}

export function reject(message: string, relationId: string): never {
  throw new SubstraitAnalysisError('invalid_binding', message, relationId);
}

export function buildScalarChain(
  args: Readonly<{
    plan: Plan;
    capabilityIds: readonly [string, ...string[]];
    dataTypes: readonly string[];
    operands: readonly Expression[];
    provider: string;
  }>
): Expression | null {
  let dataTypes = args.dataTypes;
  let operands = args.operands;
  let expression: Expression | null = null;
  for (const capabilityId of args.capabilityIds) {
    expression = buildDvtSubstraitScalarFunction({
      plan: args.plan,
      capabilityId,
      dataTypes,
      operands,
      provider: args.provider,
    });
    if (expression?.rexType.case !== 'scalarFunction') return null;
    const outputType = expression.rexType.value.outputType;
    if (outputType == null) return null;
    const outputDataType = derivedOutputDataType(outputType);
    if (outputDataType == null) return null;
    dataTypes = [outputDataType];
    operands = [expression];
  }
  return expression;
}
