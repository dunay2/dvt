/** Create a fresh producer occurrence from its admitted visible publication. */
import { TypeSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';
import { createProducerInput } from '@dvt/substrait-analysis';

import { sourceError, type ModelSqlSourceInput } from './context.js';
import { sourcePublicationOrdinals } from './publication.js';

export function createSourceProducerOccurrence(
  input: ModelSqlSourceInput,
  name: string,
  anchor: number
): ReturnType<typeof createProducerInput> {
  if (!('producer' in input.source))
    return sourceError('invalid_model', 'Expected a producer publication.');
  const bundle = createProducerInput({ ...input.source.producer, name }, anchor);
  const read = bundle.relation.relType;
  if (read.case !== 'read') return sourceError('invalid_model', 'Expected a producer Read.');
  const references = bundle.binding.producerRef!.fields;
  const ordinals = sourcePublicationOrdinals({ ...bundle, inputs: [], consumers: [] }, input);
  const rootFields = new Map(
    bundle.fields
      .filter((field) => field.parentFieldId == null)
      .map((field) => [field.outputOrdinal, field])
  );
  const fields = input.columns.map((column, outputOrdinal) => {
    const field = rootFields.get(ordinals[outputOrdinal]!)!;
    const original = read.value.baseSchema?.struct?.types[field.outputOrdinal];
    if (original == null || !equals(TypeSchema, original, column.type))
      return sourceError(
        'input_unavailable',
        'Producer occurrence is outside its current publication.'
      );
    return { ...field, outputOrdinal };
  });
  read.value.baseSchema!.names = input.columns.map((column) => column.name);
  read.value.baseSchema!.struct!.types = input.columns.map((column) => column.type);
  const visible = new Set(fields.map((field) => field.fieldId));
  return {
    ...bundle,
    fields,
    binding: {
      ...bundle.binding,
      producerRef: {
        ...bundle.binding.producerRef!,
        fields: references.filter((mapping) => visible.has(mapping.fieldId)),
      },
    },
  };
}
