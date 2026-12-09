/** Validate current publication facts and project its visible field ordinals. */
import { RelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { TypeSchema, type Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create, equals } from '@bufbuild/protobuf';
import { resolveProducerInput, type IndexedRelation } from '@dvt/substrait-analysis';

import { postgresOutputType } from '../postgresOutputType.js';

import {
  appendSourceRelation,
  nextSourceRelation,
  sourceError,
  sourceOutputFields,
  type ModelSqlSourceInput,
  type SqlCompilationState,
} from './context.js';

type ReadRelation = Extract<IndexedRelation['relation']['relType'], { case: 'read' }>['value'];
type RetainedSchema = Readonly<{ names: readonly string[]; types: readonly Type[] }>;

function publicationFieldIndex(
  entry: IndexedRelation
): ReadonlyMap<string | undefined, IndexedRelation['fields'][number] | undefined> {
  const reference = entry.binding.producerRef;
  if (reference == null) return new Map(entry.fields.map((field) => [field.displayName, field]));
  const local = new Map(entry.fields.map((field) => [field.fieldId, field]));
  return new Map(
    reference.fields.map((mapping) => [mapping.producerFieldId, local.get(mapping.fieldId)])
  );
}

export function sourcePublicationOrdinals(
  entry: IndexedRelation,
  input: ModelSqlSourceInput
): number[] {
  const fields = publicationFieldIndex(entry);
  return input.columns.map((column) => {
    const field = fields.get(column.id);
    if (field == null)
      return sourceError(
        'input_unavailable',
        'The requested field is outside the current Read publication.'
      );
    if (field.parentFieldId != null || field.displayName !== column.name)
      return sourceError(
        'input_unavailable',
        'The requested field is outside the current Read publication.'
      );
    return field.outputOrdinal;
  });
}

function retainedSchema(read: ReadRelation): RetainedSchema {
  const schema = read.baseSchema;
  if (schema?.struct == null)
    return sourceError('input_unavailable', 'The retained Read schema is unavailable.');
  return { names: schema.names, types: schema.struct.types };
}

function requireRetainedProfile(entry: IndexedRelation, read: ReadRelation): RetainedSchema {
  const schema = retainedSchema(read);
  const names = schema.names;
  const modifiers = [
    read.projection != null,
    read.filter != null,
    read.bestEffortFilter != null,
    read.common?.emitKind.case === 'emit',
  ];
  if (modifiers.some((present) => present))
    sourceError(
      'input_unavailable',
      'The retained Read is outside the admitted publication profile.'
    );
  const cardinalities = [entry.fields.length, new Set(names).size, schema.types.length];
  if (!cardinalities.every((count) => count === names.length))
    sourceError(
      'input_unavailable',
      'The retained Read is outside the admitted publication profile.'
    );
  return schema;
}

function sameSourceType(left: Type | undefined, right: Type | undefined): boolean {
  if (left == null || right == null) return false;
  return equals(TypeSchema, left, right);
}

function retainSourceType(stored: Type, published: Type): Type | null {
  if (equals(TypeSchema, stored, published)) return stored;
  if (stored.kind.case !== 'unbound') return null;
  return postgresOutputType(published) == null ? null : published;
}

export function resolveRetainedPostgresSourceTypes(
  schema: RetainedSchema,
  columns: ModelSqlSourceInput['columns']
): readonly Type[] | null {
  const facts = new Map(columns.map((column) => [column.id, column]));
  if (facts.size !== columns.length || schema.names.length !== schema.types.length) return null;
  const resolved: Type[] = [];
  for (const [ordinal, name] of schema.names.entries()) {
    const column = facts.get(name);
    if (column?.name !== name) return null;
    const type = retainSourceType(schema.types[ordinal]!, column.type);
    if (type == null) return null;
    resolved.push(type);
  }
  return resolved;
}

function admittedReadTypes(
  entry: IndexedRelation,
  input: ModelSqlSourceInput,
  schema: RetainedSchema
): readonly Type[] {
  if ('producer' in input.source)
    return resolveProducerInput(entry, input.source.producer.document).types;
  return (
    resolveRetainedPostgresSourceTypes(schema, input.source.columns ?? input.columns) ??
    sourceError(
      'input_unavailable',
      'The retained physical Read no longer matches its complete publication facts.'
    )
  );
}

export function admitRetainedSourceColumns(
  entry: IndexedRelation,
  input: ModelSqlSourceInput
): readonly Type[] {
  if (entry.relation.relType.case !== 'read')
    return sourceError('invalid_model', 'Expected a Read.');
  const read = entry.relation.relType.value;
  const schema = requireRetainedProfile(entry, read);
  const types = admittedReadTypes(entry, input, schema);
  if (types.length !== schema.types.length)
    return sourceError('input_unavailable', 'The retained visible field type changed.');
  const ordinals = sourcePublicationOrdinals(entry, input);
  if (
    ordinals.some(
      (ordinal, position) => !sameSourceType(input.columns[position]!.type, types[ordinal])
    )
  )
    return sourceError('input_unavailable', 'The retained visible field type changed.');
  return types;
}

export function projectSourcePublication(
  state: SqlCompilationState,
  entry: IndexedRelation,
  input: ModelSqlSourceInput,
  ordinals: readonly number[]
): IndexedRelation {
  if (
    ordinals.length === entry.fields.length &&
    ordinals.every((ordinal, position) => ordinal === position)
  )
    return entry;
  const binding = nextSourceRelation(state);
  return appendSourceRelation(state, {
    binding,
    inputs: [entry.binding.relationId],
    relation: create(RelSchema, {
      relType: {
        case: 'project',
        value: {
          common: {
            relAnchor: binding.relAnchor,
            emitKind: { case: 'emit', value: { outputMapping: [...ordinals] } },
          },
          input: entry.relation,
        },
      },
    }),
    fields: sourceOutputFields(
      binding.relationId,
      input.columns.map((column) => column.name),
      ordinals.map((ordinal) => entry.fields[ordinal]!.fieldId)
    ),
  });
}
