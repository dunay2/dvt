/** Resolve native RowDescription modifiers in one catalog read on the same connection. */
import type { QueryArrayConfig } from 'pg';

import { postgresTypeNameFromDataTypeId } from './postgresDataSampleSerialization.js';

type Field = Readonly<{ dataTypeID?: number; dataTypeModifier?: number }>;
type DescriptorReader = Readonly<{
  query(input: QueryArrayConfig): Promise<{ rows: readonly (readonly unknown[])[] }>;
}>;

function catalogRequests(fields: readonly Field[], names: readonly string[]) {
  return fields.flatMap(({ dataTypeID, dataTypeModifier }, index) => {
    if (dataTypeID == null || dataTypeModifier == null) return [];
    if (dataTypeModifier < 0 && names[index] !== 'unknown') return [];
    return [{ oid: dataTypeID, modifier: dataTypeModifier, index }];
  });
}

export async function postgresFieldTypeNames(
  client: DescriptorReader,
  fields: readonly Field[]
): Promise<string[]> {
  const names = fields.map((field) => postgresTypeNameFromDataTypeId(field.dataTypeID));
  const unresolved = catalogRequests(fields, names);
  if (unresolved.length === 0) return names;
  const { rows } = await client.query({
    text: `SELECT pg_catalog.format_type(field.oid, field.modifier) AS type
      FROM unnest($1::oid[], $2::integer[]) WITH ORDINALITY AS field(oid, modifier, position)
      ORDER BY field.position`,
    values: [unresolved.map((field) => field.oid), unresolved.map((field) => field.modifier)],
    rowMode: 'array',
  });
  if (rows.length !== unresolved.length) throw new Error('Incomplete PostgreSQL field descriptor.');
  unresolved.forEach(({ index }, position) => {
    const type = rows[position]?.[0];
    if (typeof type !== 'string') throw new Error('Invalid PostgreSQL type descriptor.');
    names[index] = type;
  });
  return names;
}
