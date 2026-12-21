/** Literal type construction uses the pinned protobuf; unsupported kinds fail closed. */
import type { Expression_Literal } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';

import { decimalLiteralText } from './decimalLiteral.js';
import { invalidSchema, isSchemaTypeNullable, requireSchemaType } from './schemaTypes.js';

type ScalarKind = 'string' | 'bool' | 'i32' | 'i64' | 'fp64' | 'date';
const scalarLiteralKinds = new Map<Expression_Literal['literalType']['case'], ScalarKind>([
  ['string', 'string'],
  ['boolean', 'bool'],
  ['i32', 'i32'],
  ['i64', 'i64'],
  ['fp64', 'fp64'],
  ['date', 'date'],
]);

export function deriveLiteralType(literal: Expression_Literal): Type {
  const attributes = {
    nullability: literal.nullable ? Type_Nullability.NULLABLE : Type_Nullability.REQUIRED,
    typeVariationReference: literal.typeVariationReference,
  };
  const value = literal.literalType;
  const scalar = scalarLiteralKinds.get(value.case);
  if (scalar !== undefined)
    return create(TypeSchema, { kind: { case: scalar, value: attributes } });
  switch (value.case) {
    case 'decimal': {
      decimalLiteralText(value.value);
      const { precision, scale } = value.value;
      return create(TypeSchema, {
        kind: { case: 'decimal', value: { ...attributes, precision, scale } },
      });
    }
    case 'precisionTimestampTz':
      return create(TypeSchema, {
        kind: { case: value.case, value: { ...attributes, precision: value.value.precision } },
      });
    case 'null': {
      const type = requireSchemaType(value.value);
      if (!isSchemaTypeNullable(type))
        return invalidSchema('A null literal cannot declare a required type.');
      return type;
    }
    default:
      return invalidSchema('Literal type is outside the supported schema profile.');
  }
}
