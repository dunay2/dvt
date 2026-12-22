/** Local function grammar, independent of the surrounding relational graph. */
import { create, equals } from '@bufbuild/protobuf';
import {
  AggregateRel_MeasureSchema,
  AggregateFunctionSchema,
  AggregateFunction_AggregationInvocation,
  AggregationPhase,
  type AggregateRel,
  type Expression_WindowFunction,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  buildDvtSubstraitStandardCapabilityId,
} from '@dvt/contracts';
import {
  resolveFunctionReference,
  resolvePostgresSum,
  inspectFunctionProfile,
} from '@dvt/postgres-projection';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import { sourceFieldType } from './canvasSourceRelation';

type FunctionIdentity = Readonly<{ urn: string; name: string }>;
const COUNT = { urn: 'extension:io.substrait:functions_aggregate_generic', name: 'count' };
const rankingUrn = 'extension:io.substrait:functions_arithmetic';
const phase = AggregationPhase.INITIAL_TO_RESULT;
const invocation = AggregateFunction_AggregationInvocation.ALL;

function ensure(
  plan: Plan,
  identity: FunctionIdentity,
  kind: 'aggregate-function' | 'window-function'
): number {
  const id = buildDvtSubstraitStandardCapabilityId(kind, {
    sourceKind: 'simple-extension',
    ...identity,
    name: identity.name.split(':')[0]!,
  });
  if (
    !DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.some(
      (entry) => entry.entryId === id && entry.profileStatus === 'supported-profile'
    )
  )
    throw new Error(`Function is not admitted: ${identity.name}`);
  return dvtSubstraitExpression.ensureScalarFunction(plan, identity).functionAnchor;
}

function identifies(plan: Plan, reference: number, identity: FunctionIdentity): boolean {
  const resolved = resolveFunctionReference(plan, reference);
  return (
    resolved.ok && resolved.value.urn === identity.urn && resolved.value.name === identity.name
  );
}

export const countFunction = {
  resultType: () => sourceFieldType('i64', false),
  ensure: (plan: Plan) => ensure(plan, COUNT, 'aggregate-function'),
  matches(plan: Plan, aggregate: AggregateRel): boolean {
    const measure = aggregate.measures[0];
    const reference = measure?.measure?.functionReference;
    return (
      measure != null &&
      reference != null &&
      identifies(plan, reference, COUNT) &&
      equals(
        AggregateRel_MeasureSchema,
        measure,
        create(AggregateRel_MeasureSchema, {
          measure: {
            functionReference: reference,
            phase,
            invocation,
            outputType: this.resultType(),
          },
        })
      )
    );
  },
};

export const sumFunction = {
  create(plan: Plan, operand: Expression, type: Type) {
    const binding = resolvePostgresSum(type);
    if (!binding) throw new Error('SUM requires an admitted numeric operand.');
    return binding.create(ensure(plan, binding.identity, 'aggregate-function'), operand);
  },
  matches(plan: Plan, aggregate: AggregateRel, type: Type, ordinal: number): boolean {
    const measure = aggregate.measures[0];
    const fn = measure?.measure;
    const binding = resolvePostgresSum(type);
    if (!fn || measure.filter) return false;
    if (!binding) return false;
    if (!identifies(plan, fn.functionReference, binding.identity)) return false;
    const operand = dvtSubstraitExpression.field(ordinal);
    return equals(AggregateFunctionSchema, fn, binding.create(fn.functionReference, operand));
  },
};

export const rankingNames = ['row_number', 'rank', 'dense_rank'] as const;
export type RankingName = (typeof rankingNames)[number];

export const rankingFunction = {
  resultType: () => sourceFieldType('i64', true),
  ensure(plan: Plan, name: RankingName) {
    if (!rankingNames.includes(name)) throw new Error('Unsupported ranking function.');
    return ensure(plan, { urn: rankingUrn, name }, 'window-function');
  },
  read(plan: Plan, fn: Expression_WindowFunction): RankingName | undefined {
    const profile = inspectFunctionProfile(plan, fn);
    if (!profile.ok || profile.value.identity.urn !== rankingUrn) return;
    return rankingNames.find((name) => name === profile.value.identity.name);
  },
};
