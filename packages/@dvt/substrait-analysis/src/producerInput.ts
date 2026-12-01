/** A consumer owns a Read occurrence, never the producer's relation tree. */
import { RelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create, toJson } from '@bufbuild/protobuf';
import { allocateDvtFieldId, allocateDvtRelationId } from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

import { SubstraitAnalysisError, type SubstraitDocument } from './document.js';
import type { IndexedRelation } from './relationIndex.js';
import { deriveSubstraitSchemas } from './relationSchema.js';
import { bindSchemaFields } from './schemaHierarchy.js';

export function createProducerInput(
  producer: Readonly<{ nodeId: string; name: string; document: SubstraitDocument }>,
  relAnchor: number
): {
  relation: IndexedRelation['relation'];
  binding: IndexedRelation['binding'];
  fields: SubstraitDocument['sidecar']['fields'];
} {
  const analysis = deriveSubstraitSchemas(producer.document);
  const root = analysis.index.relations.get(analysis.index.rootId)!;
  const fields = analysis.schemas.get(analysis.index.rootId)!;
  const relationId = allocateDvtRelationId();
  const ids = new Map(root.fields.map((field) => [field.fieldId, allocateDvtFieldId()]));
  const bindings = root.fields.map((field) => ({
    fieldId: ids.get(field.fieldId)!,
    relationId,
    outputOrdinal: field.outputOrdinal,
    displayName: field.displayName,
    ...(field.description == null ? {} : { description: field.description }),
    ...(field.parentFieldId == null ? {} : { parentFieldId: ids.get(field.parentFieldId)! }),
  }));
  const names = (parent?: string): string[] =>
    bindings
      .filter((field) => field.parentFieldId === parent)
      .sort((left, right) => left.outputOrdinal - right.outputOrdinal)
      .flatMap((field) => [field.displayName ?? field.fieldId, ...names(field.fieldId)]);
  return {
    relation: create(RelSchema, {
      relType: {
        case: 'read',
        value: {
          common: { relAnchor },
          readType: { case: 'namedTable', value: { names: [producer.nodeId] } },
          baseSchema: {
            names: names(),
            struct: {
              nullability: Type_Nullability.REQUIRED,
              types: fields.map((field) => field.type),
            },
          },
        },
      },
    }),
    binding: {
      relationId,
      relAnchor,
      displayName: producer.name,
      producerRef: {
        nodeId: producer.nodeId,
        fields: root.fields.map((field) => ({
          fieldId: ids.get(field.fieldId)!,
          producerFieldId: field.fieldId,
        })),
      },
    },
    fields: bindings,
  };
}

function acceptsPublishedType(
  expected: Type | undefined,
  published: Type | undefined,
  exact: boolean
): boolean {
  if (expected == null || published == null) return false;
  if (expected.kind.case === 'unbound' && published.kind.case === 'decimal') return !exact;
  return (
    jcsCanonicalize(toJson(TypeSchema, expected)) === jcsCanonicalize(toJson(TypeSchema, published))
  );
}

function orderedReadFields(
  localFields: IndexedRelation['fields'],
  reference: NonNullable<IndexedRelation['binding']['producerRef']>
): { field: IndexedRelation['fields'][number]; producerFieldId: string }[] {
  const local = new Map(localFields.map((field) => [field.fieldId, field]));
  return reference.fields
    .map(({ fieldId, producerFieldId }) => {
      const field = local.get(fieldId);
      if (!field)
        throw new SubstraitAnalysisError(
          'invalid_binding',
          'A producer reference is missing its input field.'
        );
      return { field, producerFieldId };
    })
    .filter(({ field }) => field.parentFieldId == null)
    .sort((left, right) => left.field.outputOrdinal - right.field.outputOrdinal);
}

function producerRead(entry: IndexedRelation): {
  reference: NonNullable<IndexedRelation['binding']['producerRef']>;
  types: readonly Type[];
} {
  const reference = entry.binding.producerRef;
  const relation = entry.relation.relType;
  if (relation.case !== 'read' || reference == null) {
    throw new SubstraitAnalysisError('invalid_binding', 'Expected a producer input.');
  }
  return { reference, types: relation.value.baseSchema?.struct?.types ?? [] };
}

/** Validate by published identity and schema, never by column name or ordinal. */
export function resolveProducerInput(
  entry: IndexedRelation,
  producer: SubstraitDocument,
  options: Readonly<{ exactTypeFieldIds?: ReadonlySet<string> }> = {}
): {
  analysis: ReturnType<typeof deriveSubstraitSchemas>;
  root: IndexedRelation;
  fields: IndexedRelation['fields'];
  types: readonly Type[];
} {
  const { reference, types } = producerRead(entry);
  const analysis = deriveSubstraitSchemas(producer);
  const root = analysis.index.relations.get(analysis.index.rootId)!;
  const published = bindSchemaFields(analysis.schemas.get(analysis.index.rootId)!, root.fields);
  const output = new Map(root.fields.map((field) => [field.fieldId, field]));
  const top = orderedReadFields(entry.fields, reference);
  const resolvedTypes: Type[] = [];
  for (const { field, producerFieldId } of top) {
    const current = published.get(producerFieldId);
    const type = types[field.outputOrdinal];
    const exact = options.exactTypeFieldIds?.has(field.fieldId) === true;
    if (!acceptsPublishedType(type, current?.type, exact))
      throw new SubstraitAnalysisError(
        'invalid_binding',
        'A producer field was removed or its type changed.'
      );
    resolvedTypes.push(current!.type);
  }
  return {
    analysis,
    root,
    fields: top.map((field) => output.get(field.producerFieldId)!),
    types: resolvedTypes,
  };
}
