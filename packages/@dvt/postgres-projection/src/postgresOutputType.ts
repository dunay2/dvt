/** Render and materialize an admitted Substrait type at its exact PostgreSQL precision. */
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { isAdmittedPostgresCharLength, isAdmittedPostgresDecimal } from '@dvt/contracts';

import { pgString, type PostgresAstNode } from './postgresAst.js';
import { postgresDecimalType } from './postgresDecimal.js';

type PhysicalType = { label: string; cast?: { name: string; modifiers: readonly number[] } };

const scalarTypes: ReadonlyMap<string, PhysicalType> = new Map([
  ['bool', { label: 'boolean' }],
  ['i16', { label: 'smallint' }],
  ['i32', { label: 'integer' }],
  ['i64', { label: 'bigint' }],
  ['fp32', { label: 'real' }],
  ['fp64', { label: 'double precision' }],
  ['string', { label: 'text', cast: { name: 'text', modifiers: [] } }],
  ['date', { label: 'date' }],
  ['binary', { label: 'bytea' }],
  ['uuid', { label: 'uuid' }],
]);

function boundedInteger(value: number, min: number, max: number): boolean {
  if (!Number.isInteger(value)) return false;
  return value >= min && value <= max;
}

function timestampType(precision: number, zoned: boolean): PhysicalType | null {
  if (!boundedInteger(precision, 0, 6)) return null;
  const modifiers = precision === 6 ? [] : [precision];
  const modifier = modifiers.length ? `(${precision})` : '';
  const zone = zoned ? 'with' : 'without';
  return {
    label: `timestamp${modifier} ${zone} time zone`,
    cast: { name: zoned ? 'timestamptz' : 'timestamp', modifiers },
  };
}

function characterType(name: string, label: string, length: number): PhysicalType | null {
  if (!isAdmittedPostgresCharLength(length)) return null;
  return { label: `${label}(${length})`, cast: { name, modifiers: [length] } };
}

function decimalType(precision: number, scale: number): PhysicalType | null {
  if (!isAdmittedPostgresDecimal(precision, scale)) return null;
  return {
    label: `numeric(${precision},${scale})`,
    cast: { name: 'numeric', modifiers: [precision, scale] },
  };
}

function physicalType({ kind }: Type): PhysicalType | null {
  if (!kind.value || !('typeVariationReference' in kind.value)) return null;
  if (kind.value.typeVariationReference !== 0) return null;
  return standardType(kind);
}

function standardType(kind: Type['kind']): PhysicalType | null {
  switch (kind.case) {
    case 'decimal':
      return decimalType(kind.value.precision, kind.value.scale);
    case 'precisionTimestamp':
      return timestampType(kind.value.precision, false);
    case 'precisionTimestampTz':
      return timestampType(kind.value.precision, true);
    case 'fixedChar':
      return characterType('bpchar', 'character', kind.value.length);
    case 'varchar':
      return characterType('varchar', 'character varying', kind.value.length);
    default:
      return scalarTypes.get(kind.case ?? '') ?? null;
  }
}

export function postgresOutputType(type: Type): string | null {
  return physicalType(type)?.label ?? null;
}

/** CTAS inherits expression typmods. Bind the stored type on the output expression. */
export function materializePostgresOutput(value: PostgresAstNode, type: Type): PostgresAstNode {
  const cast = physicalType(type)?.cast;
  if (!cast) return value;
  const typmods = cast.modifiers.map((ival) => ({ A_Const: { ival: { ival } } }));
  const typeName = { names: [pgString('pg_catalog'), pgString(cast.name)], typmods, typemod: -1 };
  return { TypeCast: { arg: value, typeName } };
}

/** Enforce decimal38 precision while preserving PostgreSQL's unmodified numeric result metadata. */
export function checkedPostgresDecimal38(value: PostgresAstNode, scale = 0): PostgresAstNode {
  return {
    TypeCast: {
      arg: materializePostgresOutput(value, postgresDecimalType(38, scale, true)),
      typeName: { names: [pgString('pg_catalog'), pgString('numeric')], typemod: -1 },
    },
  };
}
