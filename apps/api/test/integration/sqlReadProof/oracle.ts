import { isDeepStrictEqual } from 'node:util';

import { types, type Client, type FieldDef } from 'pg';

export type SqlColumnShape = Pick<
  FieldDef,
  'name' | 'dataTypeID' | 'dataTypeSize' | 'dataTypeModifier'
>;
export type SqlEquivalence = Readonly<{
  equivalent: boolean;
  reason: 'equal' | 'columns' | 'bag' | 'order';
  differences: number | null;
}>;

export function sameSqlColumns(
  left: readonly SqlColumnShape[],
  right: readonly SqlColumnShape[]
): boolean {
  return (
    left.length === right.length &&
    left.every((column, index) => {
      const other = right[index];
      return (
        other !== undefined &&
        column.name === other.name &&
        column.dataTypeID === other.dataTypeID &&
        column.dataTypeSize === other.dataTypeSize &&
        column.dataTypeModifier === other.dataTypeModifier
      );
    })
  );
}

function statement(sql: string): string {
  const trimmed = sql.trim();
  return trimmed.endsWith(';') ? trimmed.slice(0, -1) : trimmed;
}

async function countDifferentRows(
  client: Pick<Client, 'query'>,
  original: string,
  derived: string
): Promise<number> {
  const left = statement(original);
  const right = statement(derived);
  const difference = await client.query<{ differences: number }>(
    `SELECT count(*)::int AS differences FROM (((${left}) EXCEPT ALL (${right})) UNION ALL ((${right}) EXCEPT ALL (${left}))) AS sqlread_difference`
  );
  const count = difference.rows[0]?.differences;
  if (count === undefined || !Number.isSafeInteger(count))
    throw new Error('PostgreSQL differential returned an invalid count.');
  if (count < 0) throw new Error('PostgreSQL differential returned a negative count.');
  return count;
}

/** Query failures propagate: a syntax/connection error is never a successful negative control. */
export async function comparePostgresSql(
  client: Pick<Client, 'query'>,
  original: string,
  derived: string,
  ordered = false
): Promise<SqlEquivalence> {
  const exactTypes = {
    getTypeParser: (oid: number, format: 'text' | 'binary' = 'text') =>
      format === 'text' && (oid === types.builtins.TIMESTAMP || oid === types.builtins.TIMESTAMPTZ)
        ? (value: string) => value
        : types.getTypeParser(oid, format),
  };
  const before = await client.query({ text: original, rowMode: 'array', types: exactTypes });
  const after = await client.query({ text: derived, rowMode: 'array', types: exactTypes });
  if (!sameSqlColumns(before.fields, after.fields))
    return { equivalent: false, reason: 'columns', differences: null };
  const count = await countDifferentRows(client, original, derived);
  if (count !== 0) return { equivalent: false, reason: 'bag', differences: count };
  if (ordered && !isDeepStrictEqual(before.rows, after.rows))
    return { equivalent: false, reason: 'order', differences: 0 };
  return { equivalent: true, reason: 'equal', differences: 0 };
}
