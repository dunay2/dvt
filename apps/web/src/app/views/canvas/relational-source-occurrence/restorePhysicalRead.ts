/** Reconcile a saved physical Read with its currently published schema. */
import { clone } from '@bufbuild/protobuf';
import {
  ReadRelSchema,
  type ReadRel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { jcsCanonicalize } from '@dvt/crypto';
import { joinDataType, resolveRetainedPostgresSourceTypes } from '@dvt/postgres-projection';
import type {
  CanvasDvtCompositionField,
  CanvasDvtCompositionInput,
} from '../canvasDvtCompositionInputCatalog';
import { canvasInputSourceType } from '../canvasSourceRelation';

function resolvePublishedTypes(
  schema: ReadRel['baseSchema'],
  fields: readonly CanvasDvtCompositionField[]
): readonly Type[] | null {
  if (schema?.struct == null) return null;
  const { names, struct } = schema;
  if (names.length !== fields.length) return null;
  const columns = fields.map((field) => ({
    id: field.name,
    name: field.name,
    type: canvasInputSourceType(field),
  }));
  if (columns.some(({ type }, ordinal) => joinDataType(type) !== fields[ordinal]!.joinDataType))
    return null;
  return resolveRetainedPostgresSourceTypes({ names, types: struct.types }, columns);
}

export function restorePhysicalRead(
  saved: ReadRel,
  input: CanvasDvtCompositionInput
): ReadRel | null {
  if (saved.readType.case !== 'namedTable') return null;
  if (jcsCanonicalize(saved.readType.value.names) !== jcsCanonicalize([input.schema, input.table]))
    return null;
  const matched = resolvePublishedTypes(saved.baseSchema, input.fields);
  if (matched == null) return null;
  const current = saved.baseSchema!.struct!.types;
  if (matched.every((type, ordinal) => type === current[ordinal])) return saved;
  const read = clone(ReadRelSchema, saved);
  read.baseSchema!.struct!.types = [...matched];
  return read;
}
