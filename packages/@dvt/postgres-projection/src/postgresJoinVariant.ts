/** Fuse the final direct emission into a two-read JOIN (or its sort) on a private Plan. */
import type { RelCommon } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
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
  type SchemaField,
  type SubstraitSchemas,
} from '@dvt/substrait-analysis';

import { composeOrdinals } from './composeOrdinals.js';
import { readKeys, type PostgresJoinKeys } from './postgresJoinKeys.js';
import { hasCommonMetadata } from './substraitJoinIdentity.js';
export type { PostgresJoinKey } from './postgresJoinKeys.js';
export type PostgresJoinVariant = Readonly<{
  document: DvtSubstraitSemanticDocumentV1;
  keys: PostgresJoinKeys;
}>;

function isDirectBinding(field: IndexedRelation['fields'][number]): boolean {
  return !field.parentFieldId && !field.operandFieldIds;
}

function canCompose(
  input: IndexedRelation,
  output: IndexedRelation,
  ordinals: readonly number[]
): boolean {
  return output.fields.every((field, i) => {
    const from = input.fields[ordinals[i]!];
    return (
      from?.sourceFieldId != null && field.sourceFieldId === from.fieldId && isDirectBinding(field)
    );
  });
}

function priorOutput(common: RelCommon | undefined, input: IndexedRelation): readonly number[] {
  const prior = common?.emitKind;
  if (prior?.case === 'emit') return prior.value.outputMapping;
  return input.fields.map((field) => field.outputOrdinal);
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

function rootSchema(analysis: SubstraitSchemas): readonly SchemaField[] {
  return analysis.schemas.get(analysis.index.rootId)!;
}
function sameOutput(first: SubstraitSchemas, next: SubstraitSchemas): boolean {
  const before = rootSchema(first);
  const after = rootSchema(next);
  return (
    before.length === after.length &&
    before.every((field, i) => equals(TypeSchema, field.type, after[i]!.type))
  );
}

function rebindFields(
  source: DvtSubstraitSemanticDocumentV1,
  input: IndexedRelation
): DvtSubstraitSemanticDocumentV1['sidecar']['fields'] {
  const replacements = new Map(input.fields.map((field) => [field.fieldId, field.sourceFieldId]));
  return source.sidecar.fields
    .filter((field) => field.relationId !== input.binding.relationId)
    .map((field) => {
      const original = field.sourceFieldId && replacements.get(field.sourceFieldId);
      return original ? { ...field, sourceFieldId: original } : field;
    });
}
function rebindDocument(
  source: DvtSubstraitSemanticDocumentV1,
  plan: Plan,
  input: IndexedRelation
): DvtSubstraitSemanticDocumentV1 {
  const semanticPlan = encodeDvtSubstraitPlanV1(plan);
  const removed = input.binding.relationId;
  const fields = rebindFields(source, input);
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

type DirectProjection = NonNullable<ReturnType<typeof projectEmission>> & {
  input: IndexedRelation;
};

function acceptComposition(
  input: IndexedRelation,
  output: IndexedRelation,
  direct: NonNullable<ReturnType<typeof projectEmission>>
): DirectProjection | null {
  return canCompose(input, output, direct.ordinals) ? { input, ...direct } : null;
}
function directProjection(first: SubstraitSchemas): DirectProjection | null {
  const { relations, rootId } = first.index;
  const output = relations.get(rootId)!;
  const direct = projectEmission(output);
  if (!direct) return null;
  const input = relations.get(output.inputs[0]!)!;
  return acceptComposition(input, output, direct);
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
