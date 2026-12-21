/** Resolve the simple aggregate form without inspecting a Canvas session or changing the plan. */
import type { AggregateRel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { aggregateGrouping } from '@dvt/substrait-analysis';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import { countFunction, sumFunction } from './canvasMeasureFunctions';

function measureOperand(aggregate: AggregateRel) {
  const operand = aggregate.measures[0]?.measure?.arguments[0]?.argType;
  return operand?.case === 'value' ? dvtSubstraitExpression.fieldOrdinal(operand.value) : null;
}

/** Both the form and the command must be able to preserve every grouping and measure. */
export function aggregateSelection(plan: Plan, aggregate: AggregateRel | null) {
  if (!aggregate) return { ordinal: null, measureOrdinal: null, isSum: false, editable: false };
  const ordinal = dvtSubstraitExpression.fieldOrdinal(aggregate.groupingExpressions[0]);
  const isSum = sumFunction.matches(plan, aggregate);
  const measureOrdinal = measureOperand(aggregate);
  const supported = countFunction.matches(plan, aggregate) || (isSum && measureOrdinal != null);
  const editable =
    aggregateGrouping(aggregate) === 'single' &&
    aggregate.groupingExpressions.length === 1 &&
    aggregate.measures.length === 1 &&
    supported &&
    ordinal != null;
  return { ordinal, measureOrdinal, isSum, editable };
}
