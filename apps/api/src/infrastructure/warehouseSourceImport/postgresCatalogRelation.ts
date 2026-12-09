import { quotePostgresIdentifier } from '../postgres/postgresAuthorizedSourceObject.js';

export type PostgresTableDiscoveryRow = {
  readonly table_catalog: string;
  readonly table_schema: string;
  readonly table_name: string;
  readonly database_user?: string;
  readonly relation_kind: 'r' | 'p' | 'v' | 'm' | 'f';
  readonly row_count: number | string | null;
  readonly relation_comment?: string | null;
};

export function toPostgresQualifiedTableName(
  row: Pick<PostgresTableDiscoveryRow, 'table_schema' | 'table_name'>
): string {
  return `${quotePostgresIdentifier(row.table_schema)}.${quotePostgresIdentifier(row.table_name)}`;
}

export function postgresTableKey(
  row: Pick<PostgresTableDiscoveryRow, 'table_catalog' | 'table_schema' | 'table_name'>
): string {
  return JSON.stringify([row.table_catalog, row.table_schema, row.table_name]);
}

export function parseOptionalNonNegativeInteger(value: unknown): number | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  const parsed =
    typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined;
}
