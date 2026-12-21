/** Derive canonical grouping keys, aggregate results and the optional set index. */
import type { AggregateRel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  Type_Nullability,
  TypeSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';

import { aggregateGrouping } from './aggregateGrouping.js';
import { argumentExpressions, deriveExpressionSchema } from './schemaExpression.js';
import {
  invalidSchema,
  requireSchemaType,
  withSchemaNullability,
  type SchemaField,
} from './schemaTypes.js';

const operandScope = { rejectWindow: invalidSchema };

function groupingIndex(key: SchemaField): SchemaField {
  return {
    type: create(TypeSchema, {
      kind: { case: 'i32', value: { nullability: Type_Nullability.REQUIRED } },
    }),
    sourceFieldIds: key.sourceFieldIds,
  };
}

export function deriveAggregateSchema(
  aggregate: AggregateRel,
  input: readonly SchemaField[]
): readonly SchemaField[] {
  const grouping = aggregateGrouping(aggregate);
  const groups = aggregate.groupingExpressions.map((expression) =>
    deriveExpressionSchema(expression, input, operandScope)
  );
  const measures = aggregate.measures.map(({ measure, filter }) => {
    if (measure == null) return invalidSchema('Aggregate measure is absent.');
    const expressions = argumentExpressions(measure.arguments);
    if (filter != null) expressions.push(filter);
    const dependencies = expressions.flatMap(
      (expression) => deriveExpressionSchema(expression, input, operandScope).sourceFieldIds
    );
    return {
      type: requireSchemaType(measure.outputType),
      sourceFieldIds: [...new Set(dependencies)],
    };
  });
  if (grouping === 'single') return [...groups, ...measures];
  const key = groups[0]!;
  return [withSchemaNullability(key, true), ...measures, groupingIndex(key)];
}
