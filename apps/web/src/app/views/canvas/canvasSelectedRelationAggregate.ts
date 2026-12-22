import { aggregateSelection } from './canvasAggregateSelection';
import { countFunction, sumFunction } from './canvasMeasureFunctions';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
/** Grouping is a local AggregateRel edit, independent of the operand's relation kind. */
import { clone, create } from '@bufbuild/protobuf';
import {
  RelSchema,
  AggregationPhase,
  AggregateFunction_AggregationInvocation,
  AggregateFunctionSchema,
  type AggregateFunction,
  type Rel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PlanSchema, type Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { resolveGroupingKeys, type GroupingRequest } from './canvasGroupingKeys';
import { allocateDvtFieldId } from '@dvt/contracts';
import { cloneLocalRelation, SubstraitAnalysisError } from '@dvt/substrait-analysis';
import type { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import {
  prepareSelectedRelationUnary,
  commitSelectedRelationUnary,
  type SelectedUnaryRequest,
} from './canvasSelectedRelationUnary';
import { createRelationPassthroughFields } from './canvasRelationPassthroughFields';
import { retainCompositionOutputs } from './canvasCompositionOutputs';
import { bindRelationOutputs, relationOutputMapping } from './canvasRelationOutputBindings';

type SelectedAggregateRequest = SelectedUnaryRequest &
  GroupingRequest &
  Readonly<{
    aggregateFunction?: 'count' | 'sum';
    measureFieldId?: string;
  }>;
type Prepared = Awaited<ReturnType<typeof prepareSelectedRelationUnary>>;

function buildMeasure(
  plan: Plan,
  schema: Prepared['schema'],
  request: SelectedAggregateRequest
): AggregateFunction {
  if (request.aggregateFunction !== 'sum')
    return create(AggregateFunctionSchema, {
      functionReference: countFunction.ensure(plan),
      phase: AggregationPhase.INITIAL_TO_RESULT,
      invocation: AggregateFunction_AggregationInvocation.ALL,
      outputType: countFunction.resultType(),
    });
  const operand = schema.bindings.find(
    (field) => field.fieldId === request.measureFieldId && field.parentFieldId == null
  );
  if (operand == null)
    throw new SubstraitAnalysisError('invalid_binding', 'SUM requires an available input field.');
  return sumFunction.create(
    plan,
    dvtSubstraitExpression.field(operand.outputOrdinal),
    schema.fields[operand.outputOrdinal]!.type
  );
}

function editAggregate(
  prepared: Prepared,
  plan: Plan,
  ordinals: readonly number[],
  measure: AggregateFunction
): Rel {
  const { target, input, request, binding } = prepared;
  const keys = ordinals.map((ordinal) => dvtSubstraitExpression.field(ordinal));
  if (request.intent === 'insert')
    return create(RelSchema, {
      relType: {
        case: 'aggregate',
        value: {
          common: { relAnchor: binding.relAnchor },
          input: input.relation,
          groupingExpressions: keys,
          groupings: [{ expressionReferences: keys.map((_, index) => index) }],
          measures: [{ measure }],
        },
      },
    });
  const relation = cloneLocalRelation(target.relation, [input.relation]);
  if (relation.relType.case !== 'aggregate')
    throw new SubstraitAnalysisError('invalid_binding', 'Expected selected AggregateRel.');
  const aggregate = relation.relType.value;
  const selection = aggregateSelection(plan, aggregate, prepared.schema.fields);
  if (!selection.editable || selection.keys.length !== keys.length)
    throw new SubstraitAnalysisError(
      'unsupported_relation',
      'This grouping is outside the admitted aggregate form.',
      request.relationId
    );

  aggregate.groupingExpressions = keys;
  aggregate.measures[0]!.measure = measure;
  return relation;
}

export async function applySelectedRelationAggregate(
  session: CanvasRelationAnalysisSession,
  request: SelectedAggregateRequest
) {
  const prepared = await prepareSelectedRelationUnary(session, request, 'aggregate');
  const { target, binding, schema } = prepared;
  const { alias, ordinals } = resolveGroupingKeys(schema, request);
  const plan = clone(PlanSchema, { ...target.plan, relations: [] });
  const relation = editAggregate(prepared, plan, ordinals, buildMeasure(plan, schema, request));
  const natural = [
    ...retainCompositionOutputs(
      createRelationPassthroughFields(binding.relationId, schema.bindings),
      ordinals
    ),
    {
      fieldId: allocateDvtFieldId(),
      relationId: binding.relationId,
      outputOrdinal: ordinals.length,
      displayName: alias,
    },
  ];
  const fields = bindRelationOutputs(
    binding.relationId,
    natural,
    relationOutputMapping(relation, ordinals.length + 1),
    request.intent === 'edit' ? target.fields : []
  );
  return commitSelectedRelationUnary(session, { ...prepared, fields }, relation, plan);
}
