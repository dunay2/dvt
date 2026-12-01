/** Read one consistent view of the current Planning DB authority for the observed files. */
import pg from 'pg';
import planning from '../../scripts/planning-db-run.cjs';

const providersQuery = `
  select c.component_id as id, array(
    select t.test_path from architecture.component_test t
    where t.component_id = c.component_id and t.required order by t.test_path
  ) as tests
  from architecture.component_query c
  where c.repo_path = $1 and c.status in ('approved','implemented')
  order by c.component_id`;

const relationsQuery = `
  select relation_id as id, source_component_id as owner, relation_type as type, status
  from architecture.component_relation_query
  where target_component_id = any($1::text[]) and status <> 'deprecated'
  order by relation_id`;

const bindingsQuery = `
  select b.source_path as path, b.component_id as owner, b.role as role,
    array(select p from unnest(b.test_paths) p order by p) as tests
  from architecture.component_source_responsibility b
  join architecture.component_query c using (component_id)
  join architecture.component_responsibility r on r.responsibility_id = b.responsibility_id
  where b.source_path = any($1::text[])
    and c.status not in ('deprecated','drift') and r.status in ('approved','implemented')
  union all
  select c.repo_path, c.component_id, 'implements', array(
    select t.test_path from architecture.component_test t
    where t.component_id = c.component_id and t.required order by t.test_path
  )
  from architecture.component_query c
  where c.repo_path = any($1::text[]) and c.status in ('approved','implemented')
  order by path, owner, role, tests`;

function createPlanningClient() {
  return new pg.Client({
    connectionString:
      process.env.DVT_PLANNING_DB_URL || process.env.DATABASE_URL || planning.defaultPgUrl,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
  });
}

export async function readContractImpactAuthority(
  contractPath,
  paths,
  client = createPlanningClient()
) {
  try {
    await client.connect();
    await client.query('begin isolation level repeatable read read only');
    const { rows: providers } = await client.query(providersQuery, [contractPath]);
    const { rows: relations } = await client.query(relationsQuery, [providers.map(({ id }) => id)]);
    const { rows: bindings } = await client.query(bindingsQuery, [paths]);
    await client.query('commit');
    const { sha256HexUtf8, jcsCanonicalize } = await import('@dvt/crypto');
    const digest = sha256HexUtf8(jcsCanonicalize({ providers, relations, bindings }));
    return { providers, relations, bindings, digest };
  } finally {
    await client.end();
  }
}
