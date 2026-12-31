import { rankingFunction, type RankingName } from './canvasMeasureFunctions';
import type { DvtSubstraitSortDirection } from '@dvt/postgres-projection';
import { windowBinding } from './canvasWindowBinding';
import { selectedSortDirections } from './canvasSelectedRelationSortFetch';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
/** A window output is a ProjectRel over the selected input, not a JOIN-specific stage. */
import { clone, create } from '@bufbuild/protobuf';
import { RelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PlanSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { allocateDvtFieldId, DvtSemanticFieldNameV1Schema } from '@dvt/contracts';
import { cloneLocalRelation, SubstraitAnalysisError } from '@dvt/substrait-analysis';
import type { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { buildRankingWindow } from './canvasDvtSubstraitCalculatedExpression';
import {
  prepareSelectedRelationUnary,
  commitSelectedRelationUnary,
  type SelectedUnaryRequest,
} from './canvasSelectedRelationUnary';
import { relationOutputMapping } from './canvasRelationOutputBindings';

type WindowRequest = SelectedUnaryRequest &
  Readonly<{
    fieldId: string;
    alias: string;
    partitionFieldIds?: readonly string[];
    windowFunction?: RankingName;
    direction?: DvtSubstraitSortDirection;
  }>;
type Prepared = Awaited<ReturnType<typeof prepareSelectedRelationUnary>>;

function changePartitions(schema: Prepared['schema'], ids: readonly string[]) {
  if (new Set(ids).size !== ids.length)
    throw new SubstraitAnalysisError('invalid_binding', 'Window partition fields must be unique.');
  return ids.map((id) => {
    const field = schema.bindings.find(
      (candidate) => candidate.fieldId === id && candidate.parentFieldId == null
    );
    if (!field)
      throw new SubstraitAnalysisError(
        'invalid_binding',
        'Window partition field is not in the input.'
      );
    return dvtSubstraitExpression.field(field.outputOrdinal);
  });
}

function updateWindow(
  prepared: Prepared,
  request: WindowRequest,
  order: number,
  plan: Prepared['target']['plan']
) {
  const { target, input, schema, binding } = prepared;
  const relation =
    request.intent === 'edit'
      ? cloneLocalRelation(target.relation, [input.relation])
      : create(RelSchema, {
          relType: {
            case: 'project',
            value: {
              common: { relAnchor: binding.relAnchor },
              input: input.relation,
              expressions: [
                buildRankingWindow(plan, request.windowFunction ?? 'row_number', order),
              ],
            },
          },
        });
  const shape = windowBinding(plan, relation);
  if (shape.restriction)
    throw new SubstraitAnalysisError(
      'unsupported_relation',
      'Cannot reconfigure this window: ' + shape.restriction,
      request.relationId
    );
  const { window } = shape;
  if (request.windowFunction && request.windowFunction !== shape.name)
    window.functionReference = rankingFunction.ensure(plan, request.windowFunction);
  const direction = request.direction ?? shape.direction;
  if (!selectedSortDirections.has(direction))
    throw new SubstraitAnalysisError('invalid_binding', 'Invalid window direction.');
  const sort = window.sorts[0]!;
  sort.expr = dvtSubstraitExpression.field(order);
  sort.sortKind = { case: 'direction', value: direction };
  if (request.partitionFieldIds)
    window.partitions = changePartitions(schema, request.partitionFieldIds);
  return relation;
}

export async function applySelectedRelationWindow(
  session: CanvasRelationAnalysisSession,
  request: WindowRequest
) {
  const prepared = await prepareSelectedRelationUnary(session, request, 'project');
  const { target, schema, binding } = prepared;
  const order = schema.bindings.find(
    (field) => field.fieldId === request.fieldId && field.parentFieldId == null
  );
  const alias = DvtSemanticFieldNameV1Schema.parse(request.alias.trim());
  if (order == null || schema.bindings.some((field) => field.displayName === alias))
    throw new SubstraitAnalysisError(
      'invalid_binding',
      'Window needs an input ordering field and a distinct output name.',
      request.relationId
    );
  const plan = clone(PlanSchema, { ...target.plan, relations: [] });
  const relation = updateWindow(prepared, request, order.outputOrdinal, plan);
  const mapping = relationOutputMapping(relation, schema.fields.length + 1);
  const fields =
    request.intent === 'edit'
      ? target.fields.map((field) =>
          field.parentFieldId == null && mapping[field.outputOrdinal] === schema.fields.length
            ? { ...field, displayName: alias }
            : field
        )
      : [
          ...prepared.fields,
          {
            fieldId: allocateDvtFieldId(),
            relationId: binding.relationId,
            outputOrdinal: schema.fields.length,
            displayName: alias,
          },
        ];
  return commitSelectedRelationUnary(session, { ...prepared, fields }, relation, plan);
}
