/** Read direct keys and a reproducible measure without changing the saved plan. */
import type {
  AggregateRel,
  Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { aggregateGrouping, type RelationAnalysisResult } from '@dvt/substrait-analysis';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import { countFunction, sumFunction } from './canvasMeasureFunctions';

function sumInput(measure: AggregateRel['measures'][number]): Expression | undefined {
  const operand = measure.measure?.arguments[0]?.argType;
  if (operand?.case !== 'value') return;
  const term = operand.value.rexType;
  return term.case === 'cast' ? term.value.input : operand.value;
}

function readMeasure(
  plan: Plan,
  aggregate: AggregateRel,
  fields: RelationAnalysisResult['fields']
) {
  if (aggregate.measures.length !== 1) return;
  if (countFunction.matches(plan, aggregate)) return { kind: 'count' as const };
  const ordinal = dvtSubstraitExpression.fieldOrdinal(sumInput(aggregate.measures[0]!));
  if (ordinal == null) return;
  const type = fields[ordinal]?.type;
  if (type && sumFunction.matches(plan, aggregate, type, ordinal))
    return { kind: 'sum' as const, ordinal };
}

function directKeys(aggregate: AggregateRel) {
  if (aggregateGrouping(aggregate) !== 'single') return;
  const keys = aggregate.groupingExpressions.map((key) => dvtSubstraitExpression.fieldOrdinal(key));
  if (!keys.length || new Set(keys).size !== keys.length) return;
  if (keys.every((ordinal): ordinal is number => ordinal != null)) return keys;
}

/** The form and the command accept exactly the same aggregate shape. */
export function aggregateSelection(
  plan: Plan,
  aggregate: AggregateRel,
  fields: RelationAnalysisResult['fields']
) {
  const keys = directKeys(aggregate);
  if (!keys) return { editable: false, restriction: 'groupingKeys' } as const;
  const measure = readMeasure(plan, aggregate, fields);
  if (!measure) return { editable: false, restriction: 'groupingMeasure' } as const;
  return { editable: true, keys, measure } as const;
}
