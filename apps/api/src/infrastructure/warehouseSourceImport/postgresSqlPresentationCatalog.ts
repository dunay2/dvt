/** Native catalog projections certify literal columns and conservative builtin scalar resolution. */
import type { Client } from 'pg';

import type {
  PostgresSqlPresentationEvidence,
  SqlPresentationRelation,
} from '../../application/ports/postgresSqlPresentationEvidence.js';
export const presentationScalarTypes = [
  'bool',
  'int2',
  'int4',
  'int8',
  'float4',
  'float8',
  'numeric',
  'text',
  'varchar',
  'bpchar',
];

export const presentationColumnsSql = `
  with wanted as (
    select * from jsonb_to_recordset($1::jsonb) as x(schema text, "table" text)
  )
  select w.schema, w."table", c.relkind as relation_kind, c.oid as relation_id,
         case when c.relkind = 'v' and row_number() over (partition by c.oid order by a.attnum) = 1
              then pg_get_viewdef(c.oid, true) end as view_sql,
         a.attname as column,
         (tn.nspname = 'pg_catalog' and t.typtype = 'b' and t.typname = any($2::text[])) as scalar
  from wanted w
  join pg_namespace n on n.nspname = w.schema
  join pg_class c on c.relnamespace = n.oid and c.relname = w."table"
  join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
  left join pg_type t on t.oid = a.atttypid
  left join pg_namespace tn on tn.oid = t.typnamespace
  where has_table_privilege(c.oid, 'SELECT') and not c.relrowsecurity and not c.relhassubclass
    and (c.relkind in ('r', 'p', 'm') or (c.relkind = 'v' and c.reloptions is null))
  order by w.schema, w."table", a.attnum
  limit 10001`;

const presentationViewDependenciesSql = `
  select n.nspname as schema, c.relname as "table",
         json_agg(distinct r.ev_class::bigint) as view_ids
  from pg_rewrite r join pg_depend d on d.classid = 'pg_rewrite'::regclass and d.objid = r.oid
  join pg_class c on c.oid = d.refobjid join pg_namespace n on n.oid = c.relnamespace
  where r.ev_class = any($1::oid[]) and r.rulename = '_RETURN'
    and d.refclassid = 'pg_class'::regclass
    and (d.refobjid <> r.ev_class or d.deptype <> 'i')
  group by n.nspname, c.relname
  limit 129`;

// original_path is captured BEFORE setting the metadata transaction's trusted search_path.
// Reject all custom visible comparison overloads; merely being PostgreSQL is not a witness.
export const presentationScalarSemanticsSql = `
  with scalar_types as (
    select oid from pg_type where typnamespace = 'pg_catalog'::regnamespace and typname = any($2::text[])
  ), comparison_arguments as (
    select oid from scalar_types
    union select casttarget from pg_cast where castsource in (select oid from scalar_types) and castcontext = 'i'
  )
  select not exists (
    select 1 from pg_operator o join pg_namespace n on n.oid = o.oprnamespace
    where n.nspname = any($1::text[]) and n.nspname <> 'pg_catalog'
      and o.oprname = any(array['=', '<>', '!=', '<', '<=', '>', '>='])
  ) and not exists (
    select 1 from pg_operator o join pg_proc p on p.oid = o.oprcode
    join pg_namespace pn on pn.oid = p.pronamespace
    where o.oprnamespace = 'pg_catalog'::regnamespace
      and o.oprleft in (select oid from comparison_arguments) and o.oprright in (select oid from comparison_arguments)
      and o.oprname = any(array['=', '<>', '!=', '<', '<=', '>', '>='])
      and (pn.nspname <> 'pg_catalog' or p.provolatile <> 'i')
  ) and not exists (
    select 1 from pg_cast c join pg_type t on t.oid = c.casttarget
    left join pg_proc p on p.oid = c.castfunc
    where c.castsource in (select oid from scalar_types) and c.castcontext = 'i'
      and (t.typnamespace <> 'pg_catalog'::regnamespace
        or (c.castmethod = 'f' and p.pronamespace <> 'pg_catalog'::regnamespace))
  ) and not exists (
    select 1 from pg_cast c join pg_type s on s.oid = c.castsource
    join pg_type t on t.oid = c.casttarget
    left join pg_proc p on p.oid = c.castfunc
    where s.typnamespace = 'pg_catalog'::regnamespace and s.typname = any($2::text[])
      and ((c.castcontext = 'i' and exists (
        select 1 from pg_operator o where o.oprnamespace = 'pg_catalog'::regnamespace
          and o.oprname = any(array['=', '<>', '!=', '<', '<=', '>', '>='])
          and (o.oprleft = c.casttarget or o.oprright = c.casttarget)
      )) or t.oid in (select oid from scalar_types))
      and (t.typnamespace <> 'pg_catalog'::regnamespace
        or (c.castmethod = 'f' and (p.pronamespace <> 'pg_catalog'::regnamespace or p.provolatile <> 'i')))
  ) and not exists (
    select 1 from pg_type t join pg_proc i on i.oid = t.typinput join pg_proc o on o.oid = t.typoutput
    where t.oid in (select oid from scalar_types)
      and (i.pronamespace <> 'pg_catalog'::regnamespace or o.pronamespace <> 'pg_catalog'::regnamespace
        or i.provolatile <> 'i' or o.provolatile <> 'i')
  ) and not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = any($1::text[]) and n.nspname <> 'pg_catalog'
      and t.typname = any(array['bigint', 'int8', 'float8', 'text', 'boolean', 'bool'])
  ) as scalar_semantics`;

type CatalogColumn = {
  schema: string;
  table: string;
  column: string | null;
  relation_kind: 'r' | 'p' | 'm' | 'v';
  scalar: boolean | null;
  relation_id: number;
  view_sql: string | null;
};
const addressKey = (relation: SqlPresentationRelation): string =>
  JSON.stringify([relation.schema, relation.table]);

type Address = Pick<SqlPresentationRelation, 'schema' | 'table'>;
type Columns = Address & { columns: string[]; scalarColumns: string[] };
type CatalogView = Address & { sql: string; dependencies: Address[] };
type Dependency = Address & { view_ids: number[] };
type Catalog = {
  resolved: Map<string, Columns>;
  views: Map<number, CatalogView>;
  columnCount: number;
  definitionSize: number;
};

function recordView(catalog: Catalog, row: CatalogColumn): boolean {
  const { relation_id, schema, table, view_sql } = row;
  if (catalog.views.has(relation_id)) return true;
  if (!view_sql || view_sql.length > 65536) return false;
  catalog.definitionSize += view_sql.length;
  if (catalog.definitionSize > 262144) return false;
  catalog.views.set(relation_id, { schema, table, sql: view_sql, dependencies: [] });
  return true;
}

function recordColumn(catalog: Catalog, relation: Columns, row: CatalogColumn): boolean {
  if (!row.column || typeof row.scalar !== 'boolean') return false;
  if (relation.columns.includes(row.column)) return false;
  relation.columns.push(row.column);
  if (row.scalar) relation.scalarColumns.push(row.column);
  return row.relation_kind !== 'v' || recordView(catalog, row);
}

async function observeRelations(
  client: Pick<Client, 'query'>,
  catalog: Catalog,
  pending: readonly Address[]
): Promise<Set<number> | null> {
  const batch = new Map<string, Columns>(
    pending.map((relation) => [
      addressKey(relation),
      { ...relation, columns: [], scalarColumns: [] },
    ])
  );
  const { rows } = await client.query<CatalogColumn>(presentationColumnsSql, [
    JSON.stringify(pending),
    presentationScalarTypes,
  ]);
  catalog.columnCount += rows.length;
  if (catalog.columnCount > 10000) return null;
  const viewIds = new Set<number>();
  for (const row of rows) {
    const relation = batch.get(addressKey(row));
    if (!relation || !recordColumn(catalog, relation, row)) return null;
    if (row.relation_kind === 'v') viewIds.add(row.relation_id);
  }
  // A missing or unauthorized relation leaves its requested batch entry empty.
  for (const [key, relation] of batch) {
    if (relation.columns.length === 0) return null;
    catalog.resolved.set(key, relation);
  }
  return viewIds;
}

/** Record every edge, including back edges to an address observed in a previous batch. */
async function observeDependencies(
  client: Pick<Client, 'query'>,
  catalog: Catalog,
  viewIds: ReadonlySet<number>
): Promise<Address[] | null> {
  if (viewIds.size === 0) return [];
  const { rows } = await client.query<Dependency>(presentationViewDependenciesSql, [[...viewIds]]);
  if (rows.length > 128) return null;
  const pending: Address[] = [];
  for (const { schema, table, view_ids } of rows) {
    const relation = { schema, table };
    for (const id of view_ids) {
      const view = catalog.views.get(id);
      if (!view) return null;
      view.dependencies.push(relation);
    }
    if (!catalog.resolved.has(addressKey(relation))) pending.push(relation);
  }
  return pending;
}

function snapshot(
  { resolved, views }: Catalog,
  currentDatabase: string,
  scalarSemantics: boolean
): PostgresSqlPresentationEvidence {
  return {
    currentDatabase,
    resolvedColumns: [...resolved.values()].map(({ scalarColumns, ...relation }) => ({
      ...relation,
      ...(scalarColumns.length === relation.columns.length ? {} : { scalarColumns }),
    })),
    ...(views.size === 0 ? {} : { viewDefinitions: [...views.values()] }),
    ...(scalarSemantics ? { scalarSemantics: 'pg_catalog' as const } : {}),
  };
}

/** Read only the selected closure, retaining view boundaries and never sampling data. */
export async function readPostgresSqlPresentationCatalog(
  client: Pick<Client, 'query'>,
  input: Readonly<{
    relations: readonly SqlPresentationRelation[];
    currentDatabase: string;
    originalPath: readonly string[];
  }>
): Promise<PostgresSqlPresentationEvidence | null> {
  const catalog: Catalog = {
    resolved: new Map(),
    views: new Map(),
    columnCount: 0,
    definitionSize: 0,
  };
  let pending = [
    ...new Map(
      input.relations.map(({ schema, table }) => [addressKey({ schema, table }), { schema, table }])
    ).values(),
  ];
  while (pending.length > 0) {
    if (catalog.resolved.size + pending.length > 128) return null;
    const viewIds = await observeRelations(client, catalog, pending);
    if (!viewIds) return null;
    const dependencies = await observeDependencies(client, catalog, viewIds);
    if (!dependencies) return null;
    pending = dependencies;
  }
  const semantics = await client.query<{ scalar_semantics: boolean }>(
    presentationScalarSemanticsSql,
    [input.originalPath, presentationScalarTypes]
  );
  return snapshot(
    catalog,
    input.currentDatabase,
    semantics.rows.length === 1 && semantics.rows[0]?.scalar_semantics === true
  );
}
