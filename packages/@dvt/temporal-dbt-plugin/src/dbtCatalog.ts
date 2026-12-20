/** Validate the selected physical relation before returning a bounded catalog overview. */
import {
  DBT_CATALOG_MAX_COLUMNS,
  DbtCatalogColumnSchema,
  DbtCatalogSummarySchema,
  type DbtObservations,
} from '@dvt/contracts';

import { record } from './diagnostics/dbtNativeResult.js';

type ObjectFields = Record<string, unknown>;
type Catalog = NonNullable<DbtObservations['catalog']>;
function present(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function matchesLocation(model: ObjectFields, location: ObjectFields): boolean {
  const coordinates = [
    ['database', 'database'],
    ['schema', 'schema'],
    ['alias', 'name'],
  ] as const;
  return coordinates.every(
    ([key, target]) => present(model[key]) && model[key] === location[target]
  );
}

function documented(resource: unknown): boolean {
  return present(record(resource)['description']);
}

type Column = { index: number; name: string; type: string };
function columnIndex(index: unknown): number {
  if (typeof index !== 'number') throw new Error('DBT_CATALOG_MISSING');
  if (!Number.isSafeInteger(index) || index < 1) throw new Error('DBT_CATALOG_MISSING');
  return index;
}
function physicalColumn(raw: unknown): Column {
  const { name, index, type } = record(raw);
  if (!present(name) || !present(type)) throw new Error('DBT_CATALOG_MISSING');
  return { index: columnIndex(index), name, type };
}

function catalogSummary(model: ObjectFields, table: ObjectFields): Catalog {
  const fields = Object.values(record(table['columns']))
    .map(physicalColumn)
    .sort((a, b) => a.index - b.index);
  const descriptions = record(model['columns']);
  const columns: Catalog['columns'] = [];
  const documentedColumns = fields.filter(({ name }) => documented(descriptions[name])).length;
  for (const { name, type } of fields) {
    if (columns.length >= DBT_CATALOG_MAX_COLUMNS) continue;
    const safe = DbtCatalogColumnSchema.safeParse({ name, type });
    if (safe.success) columns.push(safe.data);
  }
  const summary = DbtCatalogSummarySchema.safeParse({
    columnCount: fields.length,
    columns,
    documentedColumns,
    documented: documented(model),
  });
  if (!summary.success) throw new Error('DBT_CATALOG_MISSING');
  return summary.data;
}

export function dbtCatalog(model: ObjectFields, receipt: ObjectFields, id: string): Catalog {
  const errors = receipt['errors'] ?? [];
  if (!Array.isArray(errors) || errors.length) throw new Error('DBT_CATALOG_MISSING');
  const table = record(record(receipt['nodes'])[id]);
  if (table['unique_id'] !== id || !matchesLocation(model, record(table['metadata'])))
    throw new Error('DBT_CATALOG_MISSING');
  return catalogSummary(model, table);
}
