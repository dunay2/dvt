/** Author FilterRel over an exact typed input, independently of the consumer's operator. */
import { canFilterField } from './canvasFilterCapabilities';
import { create, clone } from '@bufbuild/protobuf';
import { RelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PlanSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1 } from '@dvt/contracts';
import {
  cloneLocalRelation,
  SubstraitAnalysisError,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import type { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { dvtSubstraitTextComparison } from './canvasDvtSubstraitTextComparison';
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
  const conditionPlan = clone(PlanSchema, { ...target.plan, relations: [] });
  const condition = filterCondition(prepared, conditionPlan, request);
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

function filterCondition(
  { schema, input }: Awaited<ReturnType<typeof prepareSelectedRelationUnary>>,
  plan: Parameters<typeof dvtSubstraitTextComparison.create>[0],
  request: SelectedFilterRequest
) {
  const field = schema.bindings.find((item) => item.fieldId === request.fieldId);
  const capability = dvtSubstraitTextComparison.capabilities.find(
    (item) => item.capabilityId === request.capabilityId
  );
  const admitted = isSupported(request.capabilityId);
  const reject = (): never => {
    throw new SubstraitAnalysisError(
      'invalid_binding',
      'Filter field or comparison is outside the selected input scope.',
      input.binding.relationId
    );
  };
  if (!capability || !admitted) return reject();
  if (!field || field.parentFieldId != null) return reject();
  const dataType = schema.fields[field.outputOrdinal]?.type.kind.case;
  if (!canFilterField(dataType)) return reject();
  return dvtSubstraitTextComparison.create(plan, capability.operator, field.outputOrdinal, {
    text: request.value,
    dataType,
  });
}

function isSupported(id: string) {
  return DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.some(
    (entry) => entry.entryId === id && entry.profileStatus === 'supported-profile'
  );
}
