/** Localized output type shared by the read-only and editable inspectors. */
import {
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

export function formatCanvasOutputType(type: Type | undefined, allowsNull: string): string {
  const kind = type?.kind.case ?? '';
  const value = type?.kind.value;
  return value != null && 'nullability' in value && value.nullability === Type_Nullability.NULLABLE
    ? `${kind} · ${allowsNull}`
    : kind;
}
