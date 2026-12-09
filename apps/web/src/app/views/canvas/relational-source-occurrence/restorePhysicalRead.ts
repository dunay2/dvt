/** Reconcile a saved physical Read with its currently published schema. */
import { clone } from '@bufbuild/protobuf';
import {
  ReadRelSchema,
  type ReadRel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { jcsCanonicalize } from '@dvt/crypto';
import { joinDataType, resolveRetainedPostgresSourceTypes } from '@dvt/postgres-projection';
import type { CanvasDvtCompositionInput } from '../canvasDvtCompositionInputCatalog';
import { canvasInputSourceType } from '../canvasSourceRelation';

export function restorePhysicalRead(saved: ReadRel, input: CanvasDvtCompositionInput) {
  if (saved.readType.case !== 'namedTable') return null;
  if (jcsCanonicalize(saved.readType.value.names) !== jcsCanonicalize([input.schema, input.table]))
    return null;
  const schema = saved.baseSchema;
  if (schema?.struct == null) return null;
  const { names, struct } = schema;
  if (names.length !== input.fields.length) return null;
  const columns = input.fields.map((field) => ({
    id: field.name,
    name: field.name,
    type: canvasInputSourceType(field),
  }));
  if (
    columns.some(({ type }, ordinal) => joinDataType(type) !== input.fields[ordinal]!.joinDataType)
  )
    return null;
  const matched = resolveRetainedPostgresSourceTypes({ names, types: struct.types }, columns);
  if (matched == null) return null;
  if (matched.every((type, ordinal) => type === struct.types[ordinal])) return saved;
  const read = clone(ReadRelSchema, saved);
  read.baseSchema!.struct!.types = [...matched];
  return read;
}
