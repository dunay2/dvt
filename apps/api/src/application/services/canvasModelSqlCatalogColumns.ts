/** Complete only the physical column facts required by the SQL context. */
import type {
  SourceObjectCatalogResponse,
  SourceObjectColumn,
  WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { normalizeProjectionDataType } from '@dvt/postgres-projection';
import { z } from 'zod';

import { CanvasModelSqlUnavailableError } from '../ports/canvasModelSql.js';

const typedColumn = z.object({ name: z.string(), type: z.string(), nullable: z.boolean() });
export const typedSqlCatalogColumns = z.array(typedColumn);
export const sqlCatalogLookup = z.object({
  schema: z.string(),
  tableName: z.string(),
  columns: z.array(z.object({ name: z.string() })),
});

type PhysicalColumn = z.infer<typeof typedColumn>;
type CatalogLookup = z.infer<typeof sqlCatalogLookup>;

export function needsDecimalDescriptor(type: string): boolean {
  return ['numeric', 'decimal'].includes(normalizeProjectionDataType(type));
}

function verifiedDecimalColumn(
  node: WorkspaceGraphAuthoringNode,
  saved: PhysicalColumn,
  observed: PhysicalColumn
): PhysicalColumn {
  if (observed.nullable !== saved.nullable)
    throw CanvasModelSqlUnavailableError.forInput(node, 'source_columns');
  const [base] = observed.type.split('(', 1);
  if (!needsDecimalDescriptor(base ?? ''))
    throw CanvasModelSqlUnavailableError.forInput(node, 'source_columns');
  return observed;
}

function observedSourceColumns(
  page: SourceObjectCatalogResponse,
  sourceObjectId: string,
  lookup: CatalogLookup
): readonly SourceObjectColumn[] {
  if (page.kind !== 'object-page') return [];
  const source = page.objects.find(({ objectId, locator }) => {
    if (objectId !== sourceObjectId || locator.kind !== 'relation') return false;
    return locator.schema === lookup.schema && locator.name === lookup.tableName;
  });
  return source?.columns ?? [];
}

export function completeSqlCatalogColumns(
  node: WorkspaceGraphAuthoringNode,
  input: Readonly<{
    page: SourceObjectCatalogResponse;
    sourceObjectId: string;
    lookup: CatalogLookup;
    savedColumns: readonly PhysicalColumn[] | undefined;
  }>
): PhysicalColumn[] {
  const observed = observedSourceColumns(input.page, input.sourceObjectId, input.lookup);
  return input.lookup.columns.map(({ name }, ordinal) => {
    const saved = input.savedColumns?.[ordinal];
    if (saved && !needsDecimalDescriptor(saved.type)) return saved;
    const column = observed.find((candidate) => candidate.name === name);
    if (column == null) throw CanvasModelSqlUnavailableError.forInput(node, 'source_columns');
    return saved ? verifiedDecimalColumn(node, saved, column) : column;
  });
}
