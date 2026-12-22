/** Construct the admitted canonical SUM message from its catalogue overload. */
import {
  AggregateFunctionSchema,
  AggregationPhase,
  AggregateFunction_AggregationInvocation,
  type AggregateFunction,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import type { DvtSubstraitFunctionInvocationV1 } from '@dvt/contracts';

import { decimalSumScale, postgresDecimalType } from './postgresDecimal.js';
import { sourceFieldType } from './postgresInputType.js';
import { buildPostgresScalarCast } from './postgresScalarCast.js';
import { decimalSumInvocation, decimalSumProfile } from './substrait-profile/decimalSum.js';
import { arithmeticSumUrn, sumOverload } from './substrait-profile/sumCapabilities.js';

type SumBinding = Readonly<{
  identity: Readonly<{ urn: string; name: string }>;
  create: (reference: number, operand: Expression) => AggregateFunction;
}>;

function sumMessage(
  reference: number,
  operand: Expression,
  overload: DvtSubstraitFunctionInvocationV1,
  outputType: Type
): AggregateFunction {
  return create(AggregateFunctionSchema, {
    functionReference: reference,
    outputType,
    arguments: [{ argType: { case: 'value', value: operand } }],
    options: overload.options.map(({ name, preference }) => ({
      name,
      preference: [...preference],
    })),
    phase: AggregationPhase.INITIAL_TO_RESULT,
    invocation: AggregateFunction_AggregationInvocation.ALL,
  });
}

export function resolveArithmeticSum(type: Type): SumBinding | undefined {
  const overload = sumOverload(type);
  if (!overload) return;
  const result = overload.outputType;
  if (result !== 'i64' && result !== 'fp64') return;
  return {
    identity: { urn: arithmeticSumUrn, name: overload.signature },
    create: (reference, operand) =>
      sumMessage(reference, operand, overload, sourceFieldType(result, true)),
  };
}

/** Resolve eligibility and construction together. The adapter supplies the plan-local anchor. */
export function resolvePostgresSum(type: Type): SumBinding | undefined {
  const { kind } = type;
  if (kind.case === 'i64') {
    return kind.value.typeVariationReference === 0 ? decimalBinding(0, true) : undefined;
  }
  if (kind.case !== 'decimal') return resolveArithmeticSum(type);
  const scale = decimalSumScale(type);
  return scale === undefined ? undefined : decimalBinding(scale, false);
}

function decimalBinding(scale: number, widen: boolean): SumBinding | undefined {
  const invocation = decimalSumInvocation();
  if (!invocation) return;
  return {
    identity: decimalSumProfile.identity,
    create: (reference, operand) =>
      sumMessage(
        reference,
        widen ? buildPostgresScalarCast(operand, postgresDecimalType(19, 0, true)) : operand,
        invocation,
        postgresDecimalType(38, scale, true)
      ),
  };
}
