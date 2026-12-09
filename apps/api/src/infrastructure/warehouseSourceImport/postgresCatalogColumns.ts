import {
  SourceObjectConstraintSchema,
  type SourceObjectColumn,
  type SourceObjectConstraint,
} from '@dvt/contracts';
import type { Client } from 'pg';

import { postgresFieldTypeNames } from '../postgres/postgresFieldTypeNames.js';

import {
  postgresTableKey,
  toPostgresQualifiedTableName,
  type PostgresTableDiscoveryRow,
} from './postgresCatalogRelation.js';

export type PostgresColumnDiscoveryRow = {
  readonly table_catalog: string;
  readonly table_schema: string;
  readonly table_name: string;
  readonly column_name: string;
  readonly data_type: string;
  readonly is_nullable: 'YES' | 'NO';
  readonly column_comment?: string | null;
  readonly constraints?: unknown;
};

export async function loadPostgresColumnsFromDataPlane(
  client: Pick<Client, 'query'>,
  row: Pick<PostgresTableDiscoveryRow, 'table_schema' | 'table_name'>
): Promise<readonly SourceObjectColumn[]> {
  try {
    const result = await client.query(`select * from ${toPostgresQualifiedTableName(row)} limit 0`);
    const fields = result.fields ?? [];
    const typeNames = await postgresFieldTypeNames(client, fields);
    return fields
      .map((field, index) => ({
        name: field.name,
        type: typeNames[index]!,
        nullable: true,
      }))
      .filter((column) => column.name.trim().length > 0 && column.type.trim().length > 0);
  } catch (_error) {
    return [];
  }
}

export function groupPostgresColumnsByTable(
  rows: readonly PostgresColumnDiscoveryRow[]
): ReadonlyMap<string, readonly SourceObjectColumn[]> {
  const columnsByTable = new Map<string, SourceObjectColumn[]>();
  for (const row of rows) {
    const key = postgresTableKey(row);
    const columns = columnsByTable.get(key) ?? [];
    columns.push({
      name: row.column_name,
      type: row.data_type,
      nullable: row.is_nullable === 'YES',
      ...(row.column_comment?.trim() ? { comment: row.column_comment } : {}),
    });
    columnsByTable.set(key, columns);
  }
  return columnsByTable;
}

export function groupPostgresConstraintsByTable(
  rows: readonly PostgresColumnDiscoveryRow[]
): ReadonlyMap<string, readonly SourceObjectConstraint[]> {
  const constraintsByTable = new Map<string, Map<string, SourceObjectConstraint>>();
  for (const row of rows) {
    const tableConstraints = constraintsByTable.get(postgresTableKey(row)) ?? new Map();
    for (const constraint of parsePostgresConstraints(row.constraints)) {
      const key = JSON.stringify([constraint.kind, constraint.name ?? '', constraint.columns]);
      tableConstraints.set(key, constraint);
    }
    constraintsByTable.set(postgresTableKey(row), tableConstraints);
  }
  return new Map(
    Array.from(constraintsByTable.entries()).map(([key, constraints]) => [
      key,
      Array.from(constraints.values()).sort((left, right) =>
        `${left.kind}:${left.name ?? ''}`.localeCompare(`${right.kind}:${right.name ?? ''}`)
      ),
    ])
  );
}

function parsePostgresConstraints(value: unknown): readonly SourceObjectConstraint[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((constraint) => SourceObjectConstraintSchema.parse(constraint));
}
