/** Author FilterRel over an exact typed input, independently of the consumer's operator. */
import {
  canFilterField,
  inspectFilterPredicate,
  resolveDvtSubstraitFilterCapabilities,
} from './canvasFilterCapabilities';
import { create, clone } from '@bufbuild/protobuf';
import { RelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PlanSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import {
  cloneLocalRelation,
  SubstraitAnalysisError,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import type { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { canvasFilterComparison } from './canvasFilterComparison';
import {
  prepareSelectedRelationUnary,
  commitSelectedRelationUnary,
  type SelectedUnaryRequest,
} from './canvasSelectedRelationUnary';

export type SelectedFilterRequest = SelectedUnaryRequest &
  Readonly<{
    fieldId: string;
    capabilityId: string;
    value: string;
  }>;

export async function applySelectedRelationFilter(
  session: CanvasRelationAnalysisSession,
  request: SelectedFilterRequest
): Promise<SubstraitDocument> {
  const prepared = await prepareSelectedRelationUnary(session, request, 'filter');
  const { target, input, binding } = prepared;
  if (request.intent === 'edit') assertEditableFilter(session, prepared);
  const conditionPlan = clone(PlanSchema, { ...target.plan, relations: [] });
  const condition = filterCondition(session, prepared, conditionPlan, request);
  const relation =
    request.intent === 'edit'
      ? cloneLocalRelation(target.relation, [input.relation])
      : create(RelSchema, {
          relType: {
            case: 'filter',
            value: { common: { relAnchor: binding.relAnchor }, input: input.relation, condition },
          },
        });
  if (relation.relType.case === 'filter') relation.relType.value.condition = condition;
  return commitSelectedRelationUnary(session, prepared, relation, conditionPlan);
}

type PreparedFilter = Awaited<ReturnType<typeof prepareSelectedRelationUnary>>;
function assertEditableFilter(
  session: CanvasRelationAnalysisSession,
  { target, schema }: PreparedFilter
) {
  const current = target.relation.relType;
  const predicate =
    current.case === 'filter'
      ? inspectFilterPredicate(target.plan, current.value.condition, schema.fields)
      : null;
  if (predicate && session.allowsInputSchema(schema.fields[predicate.sourceOrdinal]!)) return;
  throw new SubstraitAnalysisError(
    'invalid_binding',
    'The existing predicate is not a single editable field comparison.',
    target.binding.relationId
  );
}

function filterField(
  session: CanvasRelationAnalysisSession,
  schema: PreparedFilter['schema'],
  fieldId: string
) {
  const field = schema.bindings.find((item) => item.fieldId === fieldId);
  if (!field || field.parentFieldId != null) return;
  const source = schema.fields[field.outputOrdinal];
  if (!source || !session.allowsInputSchema(source)) return;
  const { type } = source;
  if (canFilterField(type)) return { type, outputOrdinal: field.outputOrdinal };
}

function filterCondition(
  session: CanvasRelationAnalysisSession,
  { schema, input }: PreparedFilter,
  plan: Parameters<typeof canvasFilterComparison.create>[0],
  request: SelectedFilterRequest
) {
  const field = filterField(session, schema, request.fieldId);
  const reject = (): never => {
    throw new SubstraitAnalysisError(
      'invalid_binding',
      'Filter field or comparison is outside the selected input scope.',
      input.binding.relationId
    );
  };
  if (!field?.type.kind.case) return reject();
  const { type } = field;
  const capability = resolveDvtSubstraitFilterCapabilities({ dataType: field.type.kind.case }).find(
    (item) => item.capabilityId === request.capabilityId
  );
  if (!capability) return reject();
  return canvasFilterComparison.create(plan, capability.name, field.outputOrdinal, {
    text: request.value,
    type,
  });
}
