/** Reconcile a saved physical Read with its currently published schema. */
import { clone, equals } from '@bufbuild/protobuf';
import {
  ReadRelSchema,
  type ReadRel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { TypeSchema, type Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { jcsCanonicalize } from '@dvt/crypto';
import { joinDataType } from '@dvt/postgres-projection';
import type { CanvasDvtCompositionInput } from '../canvasDvtCompositionInputCatalog';
import { canvasInputSourceType } from '../canvasSourceRelation';

function matchedSourceType(
  saved: Type,
  field: CanvasDvtCompositionInput['fields'][number]
): Type | null {
  const type = canvasInputSourceType(field);
  if (joinDataType(type) !== field.joinDataType) return null;
  if (equals(TypeSchema, saved, type)) return saved;
  return saved.kind.case === 'unbound' && type.kind.case === 'i32' ? type : null;
}

export function restorePhysicalRead(saved: ReadRel, input: CanvasDvtCompositionInput) {
  if (saved.readType.case !== 'namedTable') return null;
  if (jcsCanonicalize(saved.readType.value.names) !== jcsCanonicalize([input.schema, input.table]))
    return null;
  const schema = saved.baseSchema;
  if (schema?.struct == null) return null;
  const matched = matchTypes(schema.names, schema.struct.types, input.fields);
  if (matched == null) return null;
  if (matched.every((type, ordinal) => type === schema.struct!.types[ordinal])) return saved;
  const read = clone(ReadRelSchema, saved);
  read.baseSchema!.struct!.types = matched;
  return read;
}

function matchTypes(
  names: readonly string[],
  types: readonly Type[],
  columns: CanvasDvtCompositionInput['fields']
): Type[] | null {
  if (names.length !== columns.length || types.length !== names.length) return null;
  const fields = new Map(columns.map((field) => [field.name, field]));
  const matched = names.map((name, ordinal) => {
    const field = fields.get(name);
    const type = types[ordinal];
    return type == null || field == null ? null : matchedSourceType(type, field);
  });
  return matched.every((type) => type != null) ? matched : null;
}
