/** Fuse the final direct emission into a two-read JOIN (or its sort) on a private Plan. */
import type { Rel, RelCommon } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { TypeSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';
import {
  DvtSubstraitSemanticDocumentV1Schema,
  decodeDvtSubstraitPlanV1,
  encodeDvtSubstraitPlanV1,
  type DvtSubstraitSemanticDocumentV1,
} from '@dvt/contracts';
import {
  deriveSubstraitSchemas,
  type IndexedRelation,
  type SubstraitSchemas,
} from '@dvt/substrait-analysis';

import { composeOrdinals } from './composeOrdinals.js';
import {
  inspectJoinConditionChain,
  type InspectedJoinCondition,
} from './substraitJoinConditionInspection.js';
import { hasCommonMetadata, readTableName } from './substraitJoinIdentity.js';
import { isSupportedJoinType, dvtSubstraitJoinRetainedSide } from './substraitJoinReadModel.js';

export type PostgresJoinKey = Readonly<{ schema: string; table: string; column: string }>;
export type PostgresJoinVariant = Readonly<{
  document: DvtSubstraitSemanticDocumentV1;
  keys: readonly [PostgresJoinKey, PostgresJoinKey];
}>;

function joinKey(read: Rel, ordinal: number): PostgresJoinKey | null {
  const input = read.relType;
  if (input.case !== 'read') return null;
  const name = readTableName(input.value);
  const column = input.value.baseSchema?.names[ordinal];
  return name && column ? { ...name, column } : null;
}

function equalityOrdinals(
  keys: readonly InspectedJoinCondition[] | null
): readonly [number, number] | null {
  if (keys?.length !== 1) return null;
  const [key] = keys;
  if (key?.kind === 'group' || key?.operator !== 'equal') return null;
  const { left, right } = key;
  if (left.kind !== 'field' || right.kind !== 'field') return null;
  return [Math.min(left.ordinal, right.ordinal), Math.max(left.ordinal, right.ordinal)];
}

function readKeys(plan: Plan, rel: Rel): PostgresJoinVariant['keys'] | null {
  const input = joinInput(rel)?.relType;
  if (input?.case !== 'join') return null;
  const { left, right, expression, type, postJoinFilter, advancedExtension, common } = input.value;
  if (hasCommonMetadata(common) || postJoinFilter || advancedExtension) return null;
  if (!isSupportedJoinType(type) || dvtSubstraitJoinRetainedSide(type) !== 'both') return null;
  if (left?.relType.case !== 'read' || right?.relType.case !== 'read') return null;
  const ordinals = equalityOrdinals(inspectJoinConditionChain(plan, expression));
  if (!ordinals) return null;
  const width = left.relType.value.baseSchema!.names.length;
  const a = joinKey(left, ordinals[0]);
  const b = joinKey(right, ordinals[1] - width);
  return a && b ? [a, b] : null;
}

function joinInput(rel: Rel): Rel | undefined {
  const input = rel.relType;
  if (input.case !== 'sort') return rel;
  if (hasCommonMetadata(input.value.common) || input.value.advancedExtension) return undefined;
  return input.value.input;
}

function canCompose(
  input: IndexedRelation,
  output: IndexedRelation,
  ordinals: readonly number[]
): boolean {
  return output.fields.every((field, i) => {
    const from = input.fields[ordinals[i]!];
    return (
      from?.sourceFieldId != null &&
      field.sourceFieldId === from.fieldId &&
      !field.parentFieldId &&
      !field.operandFieldIds
    );
  });
}

function priorOutput(common: RelCommon | undefined, input: IndexedRelation): readonly number[] {
  const prior = common?.emitKind;
  return prior?.case === 'emit'
    ? prior.value.outputMapping
    : input.fields.map((field) => field.outputOrdinal);
}

function fuseEmission(input: IndexedRelation, outer: RelCommon, ordinals: readonly number[]): void {
  const node = input.relation.relType;
  if (node.case !== 'sort' && node.case !== 'join') throw new Error('Unsupported emission.');
  const mapping = priorOutput(node.value.common, input);
  outer.emitKind = {
    case: 'emit',
    value: {
      $typeName: 'substrait.RelCommon.Emit',
      outputMapping: composeOrdinals(ordinals, mapping),
    },
  };
  node.value.common = outer;
}

function sameOutput(first: SubstraitSchemas, next: SubstraitSchemas): boolean {
  const before = first.schemas.get(first.index.rootId)!;
  const after = next.schemas.get(next.index.rootId)!;
  return (
    before.length === after.length &&
    before.every((field, i) => equals(TypeSchema, field.type, after[i]!.type))
  );
}

function rebindDocument(
  source: DvtSubstraitSemanticDocumentV1,
  plan: Plan,
  input: IndexedRelation
): DvtSubstraitSemanticDocumentV1 {
  const semanticPlan = encodeDvtSubstraitPlanV1(plan);
  const removed = input.binding.relationId;
  const replacements = new Map(input.fields.map((field) => [field.fieldId, field.sourceFieldId]));
  const fields = source.sidecar.fields
    .filter((field) => field.relationId !== removed)
    .map((field) => {
      const original = field.sourceFieldId && replacements.get(field.sourceFieldId);
      return original ? { ...field, sourceFieldId: original } : field;
    });
  const relations = source.sidecar.relations.filter((entry) => entry.relationId !== removed);
  return DvtSubstraitSemanticDocumentV1Schema.parse({
    ...source,
    semanticPlan,
    sidecar: { ...source.sidecar, relations, fields, semanticPlanSha256: semanticPlan.sha256 },
  });
}

function ownsAllRelations(sidecar: DvtSubstraitSemanticDocumentV1['sidecar']): boolean {
  return sidecar.relations.every((entry) => !entry.authoringOwnerRelationId && !entry.producerRef);
}

function hasModifiers(
  expressions: readonly unknown[],
  advancedExtension: unknown,
  common: RelCommon | undefined
): boolean {
  return expressions.length > 0 || advancedExtension != null || hasCommonMetadata(common);
}

function projectEmission(
  output: IndexedRelation
): { common: RelCommon; ordinals: readonly number[] } | null {
  const project = output.relation.relType;
  if (project.case !== 'project') return null;
  const { common, advancedExtension, expressions } = project.value;
  if (hasModifiers(expressions, advancedExtension, common)) return null;
  if (common?.emitKind.case !== 'emit') return null;
  return { common, ordinals: common.emitKind.value.outputMapping };
}

function directProjection(
  first: SubstraitSchemas
): { common: RelCommon; input: IndexedRelation; ordinals: readonly number[] } | null {
  const { relations, rootId } = first.index;
  const output = relations.get(rootId)!;
  const direct = projectEmission(output);
  if (!direct) return null;
  const { common, ordinals } = direct;
  const input = relations.get(output.inputs[0]!)!;
  return canCompose(input, output, ordinals) ? { input, common, ordinals } : null;
}

export function postgresJoinVariant(
  source: DvtSubstraitSemanticDocumentV1
): PostgresJoinVariant | null {
  const { sidecar } = DvtSubstraitSemanticDocumentV1Schema.parse(source);
  const plan = decodeDvtSubstraitPlanV1(source);
  if (!ownsAllRelations(sidecar) || plan.relations.length !== 1) return null;
  const root = plan.relations[0]!.relType;
  if (root.case !== 'root') return null;
  const first = deriveSubstraitSchemas({ plan, sidecar });
  const direct = directProjection(first);
  if (!direct) return null;
  const { input, common, ordinals } = direct;
  const keys = readKeys(plan, input.relation);
  if (!keys) return null;
  fuseEmission(input, common, ordinals);
  root.value.input = input.relation;
  const document = rebindDocument(source, plan, input);
  const next = deriveSubstraitSchemas({ plan, sidecar: document.sidecar });
  return sameOutput(first, next) ? { document, keys } : null;
}
