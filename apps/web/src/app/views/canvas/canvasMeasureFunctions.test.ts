import { create } from '@bufbuild/protobuf';
import {
  AggregateRelSchema,
  AggregateFunction_AggregationInvocation,
  AggregationPhase,
  Expression_WindowFunctionSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { describe, expect, it } from 'vitest';
import { postgresDefaultWindowBounds } from '@dvt/postgres-projection';
import { createSourcePlan } from './canvasSourceDocument';
import { countFunction, rankingFunction } from './canvasMeasureFunctions';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';

describe('local measure function grammar', () => {
  it('shares declarations without restricting other functions in the same namespace', () => {
    const plan = createSourcePlan();
    const reference = rankingFunction.ensure(plan, 'row_number');
    dvtSubstraitExpression.ensureScalarFunction(plan, {
      urn: 'extension:io.substrait:functions_arithmetic',
      name: 'add',
    });
    const fn = create(Expression_WindowFunctionSchema, {
      functionReference: reference,
      outputType: rankingFunction.resultType(),
      phase: AggregationPhase.INITIAL_TO_RESULT,
      invocation: AggregateFunction_AggregationInvocation.ALL,
      partitions: [dvtSubstraitExpression.field(2)],
      ...postgresDefaultWindowBounds,
    });
    expect(rankingFunction.read(plan, fn)).toBe('row_number');
    expect(rankingFunction.ensure(plan, 'row_number')).toBe(reference);
    expect(plan.extensions).toHaveLength(2);
    fn.invocation = AggregateFunction_AggregationInvocation.DISTINCT;
    expect(rankingFunction.read(plan, fn)).toBeUndefined();
  });

  it('does not present filtered or argument-bearing COUNT as editable COUNT(*)', () => {
    const plan = createSourcePlan();
    const aggregate = create(AggregateRelSchema, {
      measures: [
        {
          measure: {
            functionReference: countFunction.ensure(plan),
            outputType: countFunction.resultType(),
            phase: AggregationPhase.INITIAL_TO_RESULT,
            invocation: AggregateFunction_AggregationInvocation.ALL,
          },
        },
      ],
    });
    expect(countFunction.matches(plan, aggregate)).toBe(true);
    aggregate.measures[0]!.filter = dvtSubstraitExpression.literal({
      dataType: 'bool',
      value: true,
    });
    expect(countFunction.matches(plan, aggregate)).toBe(false);
    aggregate.measures[0]!.filter = undefined;
    aggregate.measures[0]!.measure!.arguments.push({
      $typeName: 'substrait.FunctionArgument',
      argType: { case: 'value', value: dvtSubstraitExpression.field(0) },
    });
    expect(countFunction.matches(plan, aggregate)).toBe(false);
  });
});
