/** One provider-type adapter for physical and externally published input fields. */
import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';

import { postgresDecimalType } from './postgresDecimal.js';
import {
  postgresTypeDeclaration,
  type PostgresTypeDeclaration,
} from './postgresTypeDeclaration.js';
export { normalizeProjectionDataType } from './postgresTypeDeclaration.js';

export const STRING_DATA_TYPES = new Set([
  'text',
  'string',
  'varchar',
  'character varying',
  'char',
  'character',
  'bpchar',
]);

export const TIMESTAMPTZ_DATA_TYPES = {
  has: (physicalType: string): boolean =>
    postgresTypeDeclaration(physicalType)?.kind === 'precisionTimestampTz',
};

type FieldKind = PostgresTypeDeclaration['kind'];

export function resolvePostgresSourceDataType(physicalType: string): FieldKind | null {
  return postgresTypeDeclaration(physicalType)?.kind ?? null;
}

export function resolvePostgresInputDataType(physicalType: string): FieldKind | null {
  return resolvePostgresSourceDataType(physicalType);
}

function createFieldType(declaration: PostgresTypeDeclaration | null, nullable: boolean): Type {
  if (declaration == null) return create(TypeSchema, { kind: { case: 'unbound', value: {} } });
  const nullability = nullable ? Type_Nullability.NULLABLE : Type_Nullability.REQUIRED;
  const { kind } = declaration;
  switch (kind) {
    case 'decimal':
      return postgresDecimalType(declaration.precision, declaration.scale, nullable);
    case 'fixedChar':
    case 'varchar':
      return create(TypeSchema, {
        kind: { case: kind, value: { nullability, length: declaration.length } },
      });
    case 'precisionTimestamp':
    case 'precisionTimestampTz':
      return create(TypeSchema, {
        kind: { case: kind, value: { nullability, precision: declaration.precision } },
      });
    default:
      return create(TypeSchema, { kind: { case: kind, value: { nullability } } });
  }
}

export function resolvePostgresFieldType(physicalType: string, nullable: boolean): Type {
  return createFieldType(postgresTypeDeclaration(physicalType), nullable);
}

export function sourceFieldType(kind: FieldKind | null, nullable: boolean): Type {
  if (kind === 'precisionTimestamp' || kind === 'precisionTimestampTz')
    return createFieldType({ kind, precision: 6 }, nullable);
  return resolvePostgresFieldType(kind ?? '', nullable);
}
