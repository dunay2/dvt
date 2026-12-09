import {
  buildRelationalSourceObjectId,
  type RelationalSourceObjectLocator,
  type SourceObject,
  type SourceObjectColumn,
  type SourceObjectConstraint,
} from '@dvt/contracts';
import type { Client } from 'pg';

import {
  groupPostgresColumnsByTable,
  groupPostgresConstraintsByTable,
  loadPostgresColumnsFromDataPlane,
  type PostgresColumnDiscoveryRow,
} from './postgresCatalogColumns.js';
import { estimateCatalogRowCount, loadPostgresRelationByteSize } from './postgresCatalogMetrics.js';
import { postgresTableKey, type PostgresTableDiscoveryRow } from './postgresCatalogRelation.js';
import { buildPostgresSourceObjectMetricEvidence } from './postgresSourceObjectMetricEvidence.js';
type ObjectEvidence = Readonly<{ observedAt: string; allowExactRowCount: boolean }>;
export async function postgresCatalogObjects(
  client: Pick<Client, 'query'>,
  rows: readonly PostgresTableDiscoveryRow[],
  columnRows: readonly PostgresColumnDiscoveryRow[],
  evidence: ObjectEvidence
): Promise<SourceObject[]> {
  const columns = groupPostgresColumnsByTable(columnRows);
  const constraints = groupPostgresConstraintsByTable(columnRows);
  const objects: SourceObject[] = [];
  for (const row of rows) {
    const key = postgresTableKey(row);
    const object = await toPostgresSourceObject(
      client,
      row,
      { columns: columns.get(key) ?? [], constraints: constraints.get(key) ?? [] },
      evidence
    );
    if (object !== null) objects.push(object);
  }
  return objects;
}
async function toPostgresSourceObject(
  client: Pick<Client, 'query'>,
  row: PostgresTableDiscoveryRow,
  {
    columns,
    constraints,
  }: { columns: readonly SourceObjectColumn[]; constraints: readonly SourceObjectConstraint[] },
  { observedAt, allowExactRowCount }: ObjectEvidence
): Promise<SourceObject | null> {
  const fallbackColumns =
    columns.length > 0 ? columns : await loadPostgresColumnsFromDataPlane(client, row);
  const rowCount = await estimateCatalogRowCount(client, row, allowExactRowCount);
  if (rowCount === null) {
    return null;
  }
  const byteSize = await loadPostgresRelationByteSize(client, row);

  const metricEvidence = buildPostgresSourceObjectMetricEvidence({
    observedAt,
    rowCount,
    byteSize: byteSize ?? null,
    columns: fallbackColumns,
  });
  const locator: RelationalSourceObjectLocator = {
    kind: 'relation',
    catalog: row.table_catalog,
    schema: row.table_schema,
    name: row.table_name,
    relationType: postgresRelationType(row.relation_kind),
  };
  return {
    objectId: buildRelationalSourceObjectId(locator),
    displayName: row.table_name,
    ...(row.relation_comment?.trim() ? { comment: row.relation_comment } : {}),
    locator,
    metricEvidence,
    ...(fallbackColumns.length > 0 ? { columns: [...fallbackColumns] } : {}),
    ...(constraints.length > 0 ? { constraints: [...constraints] } : {}),
  };
}

function postgresRelationType(
  relationKind: PostgresTableDiscoveryRow['relation_kind']
): RelationalSourceObjectLocator['relationType'] {
  switch (relationKind) {
    case 'r':
      return 'table';
    case 'p':
      return 'partitioned-table';
    case 'v':
      return 'view';
    case 'm':
      return 'materialized-view';
    case 'f':
      return 'foreign-table';
  }
}
