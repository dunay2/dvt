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

import { sourceFieldType } from './postgresInputType.js';
import { sumOverload } from './substrait-profile/sum.js';

export function createSumFunction(
  reference: number,
  operand: Expression,
  type: Type
): AggregateFunction {
  const overload = sumOverload(type);
  if (overload == null) throw new Error('SUM requires an admitted numeric operand.');
  const result = overload.outputType;
  if (result !== 'i64' && result !== 'fp64')
    throw new Error('SUM catalogue result must be i64 or fp64.');
  return create(AggregateFunctionSchema, {
    functionReference: reference,
    outputType: sourceFieldType(result, true),
    arguments: [{ argType: { case: 'value', value: operand } }],
    options: overload.options.map((option) => ({
      name: option.name,
      preference: [...option.preference],
    })),
    phase: AggregationPhase.INITIAL_TO_RESULT,
    invocation: AggregateFunction_AggregationInvocation.ALL,
  });
}
