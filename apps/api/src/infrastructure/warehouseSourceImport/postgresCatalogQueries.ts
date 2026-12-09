import type { SourceObjectCatalogRequest } from '@dvt/contracts';
import type { Client } from 'pg';

import type { PostgresTableDiscoveryRow } from './postgresCatalogRelation.js';
import { parseOptionalNonNegativeInteger } from './postgresCatalogRelation.js';
type ObjectPage = Exclude<SourceObjectCatalogRequest, { kind: 'schema-list' }>;
const relationSelect = [
  'select current_database() as table_catalog, current_user as database_user, namespace.nspname as table_schema, relation.relname as table_name, relation.relkind as relation_kind,',
  "obj_description(relation.oid, 'pg_class') as relation_comment,",
  "case when relation.reltuples >= 0 then relation.reltuples::bigint when relation.relkind in ('r', 'p', 'm') then pg_stat_get_live_tuples(relation.oid)::bigint else null end as row_count",
].join(' ');
const catalogSources = [
  'from pg_class relation join pg_namespace namespace on namespace.oid = relation.relnamespace',
  "where namespace.nspname not in ('pg_catalog', 'information_schema')",
  "and relation.relkind in ('r', 'p', 'v', 'm', 'f')",
  "and has_table_privilege(relation.oid, 'SELECT')",
].join(' ');
const relationOrder = 'order by table_catalog, table_schema, table_name';
export function queryCatalogRelations(client: Pick<Client, 'query'>) {
  return client.query<PostgresTableDiscoveryRow>(
    [relationSelect, catalogSources, relationOrder].join(' ')
  );
}
export function queryCatalogPage(
  client: Pick<Client, 'query'>,
  request: ObjectPage,
  cursor: readonly string[]
) {
  const scope =
    request.kind === 'schema-page'
      ? {
          where: 'current_database() = $1 and namespace.nspname = $2 and relation.relname > $3',
          values: [request.catalog, request.schema],
        }
      : {
          where:
            'position(lower($1) in lower(relation.relname)) > 0 and (namespace.nspname, relation.relname) > ($2, $3)',
          values: [request.name, cursor[1] ?? ''],
        };
  return client.query<PostgresTableDiscoveryRow>(
    [relationSelect, catalogSources, 'and', scope.where, relationOrder, 'limit $4'].join(' '),
    [...scope.values, cursor[2] ?? '', request.limit + 1]
  );
}
export async function countCatalogRelations(
  client: Pick<Client, 'query'>
): Promise<{ objectCount: number }> {
  const result = await client.query<{ object_count: string | number }>(
    `select count(*)::bigint as object_count ${catalogSources}`
  );
  const objectCount = parseOptionalNonNegativeInteger(result.rows[0]?.object_count);
  if (objectCount === undefined)
    throw new Error('Postgres relation count was not a non-negative safe integer.');
  return { objectCount };
}
