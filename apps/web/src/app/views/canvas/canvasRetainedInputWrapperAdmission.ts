/**
 * Owned concern: admit transparent unary chains anchored to an exact retained producer.
 * @baseline ADR-0064: FieldId and provenance, never display names alone, establish identity.
 * @decision Validate each Filter/Sort/Fetch hop and resolve admitted predicate function identity.
 * @consequence Different producers and changed output contracts remain non-executable.
 * @version 1.1.0
 */
import { equals } from '@bufbuild/protobuf';
import { TypeSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { comparisonFunctionIdentity } from '@dvt/postgres-projection';
import {
  deriveSubstraitSchemas,
  indexSubstraitRelations,
  readRelationStructure,
  type IndexedRelation,
  type SchemaField,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import { canvasCanonicalProducerIdentity } from './canvasCanonicalProducerIdentity';
import { projectCanvasStagedDocument } from './canvasStagedOperationDocument';
import { fetchValue } from './canvasUnaryLiteral';
import { selectedSortDirections } from './canvasSelectedRelationSortFetch';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import { inspectFilterPredicate } from './canvasFilterCapabilities';

export type RetainedInputWrapper = Readonly<{
  entry: IndexedRelation;
  filterFunction?: ReturnType<typeof comparisonFunctionIdentity>;
}>;

function filterFunctionIdentity(
  wrapper: IndexedRelation,
  plan: SubstraitDocument['plan'],
  schema: readonly SchemaField[]
): ReturnType<typeof comparisonFunctionIdentity> | null {
  const variant = wrapper.relation.relType;
  if (variant.case !== 'filter') return null;
  const predicate = inspectFilterPredicate(plan, variant.value.condition, schema);
  return predicate ? comparisonFunctionIdentity(predicate.operator) : null;
}

type RelationType = IndexedRelation['relation']['relType'];
type Sort = Extract<RelationType, { case: 'sort' }>['value']['sorts'][number];
type Fetch = Extract<RelationType, { case: 'fetch' }>['value'];

function validSort(sort: Sort) {
  return sort.sortKind.case === 'direction' && selectedSortDirections.has(sort.sortKind.value);
}
function sortOrdinal(sort: Sort) {
  return dvtSubstraitExpression.fieldOrdinal(sort.expr);
}
function validKeys(sorts: Sort[], width: number) {
  const ordinals = sorts.map(sortOrdinal);
  if (!ordinals.length || new Set(ordinals).size !== ordinals.length) return false;
  return (
    ordinals.every((ordinal) => ordinal != null && ordinal >= 0 && ordinal < width) &&
    sorts.every(validSort)
  );
}
function validFetch(expr: Fetch['countExpr']) {
  return expr == null || typeof fetchValue(expr) === 'bigint';
}
function validRange(fetch: Fetch) {
  return validFetch(fetch.offsetExpr) && validFetch(fetch.countExpr);
}
function transparentParameters(variant: RelationType, width: number) {
  switch (variant.case) {
    case 'filter':
      return !variant.value.advancedExtension;
    case 'sort':
      return !variant.value.advancedExtension && validKeys(variant.value.sorts, width);
    case 'fetch':
      return !variant.value.advancedExtension && validRange(variant.value);
    default:
      return false;
  }
}

type Field = IndexedRelation['fields'][number];
function preservesPresentation(field: Field, output: Field) {
  return (
    output.outputOrdinal === field.outputOrdinal &&
    output.displayName === field.displayName &&
    output.description === field.description
  );
}
function matchesField(field: Field, output: Field | undefined, parentId: string | undefined) {
  if (!output) return false;
  if (output.fieldId === field.fieldId || output.operandFieldIds != null) return false;
  return output.parentFieldId === parentId && preservesPresentation(field, output);
}
function preservesBindings(input: IndexedRelation, wrapper: IndexedRelation) {
  const outputs = new Map(wrapper.fields.map((field) => [field.sourceFieldId, field]));
  if (outputs.size !== input.fields.length || wrapper.fields.length !== input.fields.length)
    return false;
  return input.fields.every((field) => {
    const parent =
      field.parentFieldId == null ? undefined : outputs.get(field.parentFieldId)?.fieldId;
    return matchesField(field, outputs.get(field.fieldId), parent);
  });
}
function sequential(mapping: readonly number[], width: number) {
  return mapping.length === width && mapping.every((ordinal, index) => ordinal === index);
}
function identityMapping(wrapper: IndexedRelation, width: number) {
  const common = readRelationStructure(wrapper.relation).common;
  if (!common) return true;
  if (common.hint != null || common.advancedExtension != null) return false;
  const emit = common.emitKind;
  if (emit.case !== 'emit') return true;
  return sequential(emit.value.outputMapping, width);
}
function isTransparent(wrapper: IndexedRelation, input: IndexedRelation) {
  const width = input.fields.filter((field) => field.parentFieldId == null).length;
  return (
    transparentParameters(wrapper.relation.relType, width) &&
    identityMapping(wrapper, width) &&
    preservesBindings(input, wrapper)
  );
}
function retainedProducer(saved: SubstraitDocument, producer: SubstraitDocument, id: string) {
  const original = projectCanvasStagedDocument(saved, id);
  const retained = projectCanvasStagedDocument(producer, id);
  if (!original || !retained) return false;
  const identity = canvasCanonicalProducerIdentity(original);
  return identity != null && identity === canvasCanonicalProducerIdentity(retained);
}

type Chain = ReturnType<typeof deriveSubstraitSchemas>;
function preservesTypes(before: readonly SchemaField[], after: readonly SchemaField[]) {
  return (
    before.length === after.length &&
    before.every((field, i) => equals(TypeSchema, field.type, after[i]!.type))
  );
}
function inspectWrapper(
  chain: Chain,
  wrapper: IndexedRelation,
  plan: SubstraitDocument['plan']
): RetainedInputWrapper | null {
  const input = chain.index.relations.get(wrapper.inputs[0]!)!;
  if (!isTransparent(wrapper, input)) return null;
  const before = chain.schemas.get(input.binding.relationId)!;
  const after = chain.schemas.get(wrapper.binding.relationId)!;
  if (!preservesTypes(before, after)) return null;
  const filterFunction =
    wrapper.relation.relType.case === 'filter'
      ? filterFunctionIdentity(wrapper, plan, before)
      : undefined;
  return filterFunction === null ? null : { entry: wrapper, filterFunction };
}

export function admitCanvasRetainedInputWrappers(
  saved: SubstraitDocument,
  originalId: string,
  producer: SubstraitDocument,
  producerId: string
): readonly RetainedInputWrapper[] | null {
  if (!retainedProducer(saved, producer, originalId)) return null;
  const previous = indexSubstraitRelations(saved);
  if (!previous.ok) return null;
  const current = deriveSubstraitSchemas(producer);
  if (current.index.rootId !== producerId) return null;
  return collectWrappers(current, previous.index.relations, producer.plan, originalId);
}

function collectWrappers(
  current: Chain,
  existing: Chain['index']['relations'],
  plan: SubstraitDocument['plan'],
  originalId: string
) {
  const chain: RetainedInputWrapper[] = [];
  let id = current.index.rootId;
  while (id !== originalId) {
    const wrapper = current.index.relations.get(id)!;
    if (existing.has(id) || wrapper.inputs.length !== 1) return null;
    const step = inspectWrapper(current, wrapper, plan);
    if (!step) return null;
    chain.unshift(step);
    id = wrapper.inputs[0]!;
  }
  return chain;
}
