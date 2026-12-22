/** Real PostgreSQL proof: the inspection consumer rewrites with native evidence, without changing producer bytes. */
import { createRequire } from 'node:module';
import { URL } from 'node:url';

import {
  DvtTransformAuthoringAuthorityV1Schema,
  TransformSqlProjectionRequestSchema,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import { renderPostgresAst, simplifyPostgresSqlAst } from '@dvt/postgres-projection';
import { Client } from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { parsePostgresTransformSqlStructure } from '../../../src/application/services/postgresTransformSqlPolicy.js';
import { ProjectCanvasTransformSqlQuery } from '../../../src/application/services/projectCanvasTransformSqlQuery.js';
import { PostgresSqlPresentationEvidenceReader } from '../../../src/infrastructure/warehouseSourceImport/PostgresSqlPresentationEvidenceReader.js';
import { buildDvtJoinPreviewDraft } from '../../fixtures/dvtJoinPreviewFixture.js';

import { createSqlReadTables, seedSqlReadDataset, sqlReadDatasets } from './fixtures.js';
import { comparePostgresSql } from './oracle.js';
import { fixtureProjection, presentationFixture } from './presentation.fixtures.js';

type Lease = Readonly<{ url: string; dispose(): Promise<void> }>;
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../../scripts/disposable-postgres-database.cjs'
) as { allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease> };
const adminUrl = process.env.DVT_PG_URL;

describe.skipIf(adminUrl === undefined)('Native readable SQL inspection', () => {
  let lease: Lease, client: Client;
  beforeAll(async () => {
    if (adminUrl === undefined) throw new Error('Native PostgreSQL URL is required.');
    lease = await allocateDisposablePostgresDatabase(adminUrl, 'sqlread_3786');
    client = new Client({ connectionString: lease.url });
    await client.connect();
    await createSqlReadTables(client);
  });
  afterAll(async () => {
    try {
      await client?.end();
    } finally {
      await lease?.dispose();
    }
  });
  afterEach(async () => {
    await client.query(`drop view if exists public.clientes, public.pedidos, public.volatile_orders, raw.client_view;
      drop schema if exists custom cascade; drop schema if exists cast_proof cascade;
      drop table if exists raw.child, raw.parent, raw.order_details;
      alter table raw.orders drop column if exists customer;
      alter table raw.orders drop column if exists order_date;
      alter table raw.items disable row level security`);
  });

  it('observes complete real columns and proves builtin scalar resolution', async () => {
    const f = presentationFixture(lease.url);
    const evidence = await f.reader.read({
      credentialRef: 'proof-credential',
      database: new URL(lease.url).pathname.slice(1),
      relations: [{ schema: 'raw', table: 'orders' }],
    });
    expect(evidence).toEqual({
      currentDatabase: new URL(lease.url).pathname.slice(1),
      resolvedColumns: [
        { schema: 'raw', table: 'orders', columns: ['order_id', 'client_id', 'amount'] },
      ],
      scalarSemantics: 'pg_catalog',
    });
  });

  for (const dataset of sqlReadDatasets)
    it(`rewrites the external-producer JOIN with equivalent names, types, NULLs and duplicates: ${dataset.name}`, async () => {
      await seedSqlReadDataset(client, dataset);
      const f = presentationFixture(lease.url),
        originalDocument = globalThis.structuredClone(f.draft);
      const original = await f.query.execute(f.request, f.context);
      const result = await f.query.execute({ ...f.request, presentation: 'readable' }, f.context);
      expect(result.sql).toBe(original.sql);
      expect(result.provenance).toEqual(original.provenance);
      expect(result.presentation?.status).toBe('rewritten');
      if (result.presentation?.status !== 'rewritten')
        throw new Error(JSON.stringify(result.presentation));
      expect(result.presentation.steps.length).toBeGreaterThan(0);
      expect(result.presentation.sql.match(/select/gi)).toHaveLength(1);
      expect(await comparePostgresSql(client, original.sql, result.presentation.sql)).toEqual({
        equivalent: true,
        reason: 'equal',
        differences: 0,
      });
      const manual = await parsePostgresTransformSqlStructure(
        'select o.order_id as order_id, o.client_id as client_id, c.client_id as client_client_id, c.country as country from raw.orders o join raw.client c on o.client_id = c.client_id'
      );
      if (manual.status !== 'valid') throw new Error('Expected valid equivalent manual JOIN.');
      const evidence = await f.reader.read({
        credentialRef: 'proof-credential',
        database: new URL(lease.url).pathname.slice(1),
        relations: [
          { schema: 'raw', table: 'client' },
          { schema: 'raw', table: 'orders' },
        ],
      });
      if (evidence === null) throw new Error('Expected real native resolution evidence.');
      const manualResult = simplifyPostgresSqlAst(manual.ast, evidence);
      expect(manualResult.retained).toBeUndefined();
      expect(
        await comparePostgresSql(
          client,
          result.presentation.sql,
          await renderPostgresAst(manualResult.ast)
        )
      ).toEqual({ equivalent: true, reason: 'equal', differences: 0 });
      expect(f.draft).toEqual(originalDocument);
      expect((await f.query.execute(f.request, f.context)).sql).toBe(original.sql);
    });

  it('estimates the published three-input JOIN with the exact native column catalogue', async () => {
    await seedSqlReadDataset(client, sqlReadDatasets[0]!);
    await client.query(`CREATE TABLE raw.order_details(order_id text NOT NULL,product text NOT NULL);
      INSERT INTO raw.order_details VALUES ('O-001','Book'),('O-001','Book'),('O-002','Pen');
      ALTER TABLE raw.orders ADD COLUMN customer text`);
    const f = presentationFixture(lease.url);
    const draft = buildDvtJoinPreviewDraft(3);
    const target = draft.nodes.find((node) => node.role === 'transform')!;
    const authority = DvtTransformAuthoringAuthorityV1Schema.parse(
      target.metadata?.transformAuthoring
    );
    const config = {
      materialized: 'table',
      resultTarget: {
        schemaVersion: 'dvt-transform-result-target.v1',
        connectionRef: authority.semanticDocument.sidecar.relations[0]!.sourceRef!.connectionRef,
        schema: 'public',
        relation: 'joined_orders',
      },
    };
    const published = {
      ...draft,
      nodes: draft.nodes.map((node) =>
        node === target ? { ...node, metadata: { ...node.metadata, config } } : node
      ),
    };
    const query = new ProjectCanvasTransformSqlQuery({
      projection: fixtureProjection(published, new Map()),
      presentation: f.presentation,
    });
    const result = await query.execute(
      TransformSqlProjectionRequestSchema.parse({
        canvasId: draft.activeCanvasId ?? draft.canvas.id,
        transformNodeId: target.id,
        semanticPlanSha256: authority.semanticDocument.semanticPlan.sha256,
        presentation: 'compare',
      }),
      f.context
    );
    if (result.presentation?.status !== 'rewritten')
      throw new Error(JSON.stringify(result.presentation));
    expect(result.presentation.comparison?.original.sqlSha256).toBe(sha256HexUtf8(result.sql));
    expect(result.presentation.sql.match(/::text/g)).toHaveLength(5);
    expect(result.presentation.sql.match(/SELECT/gi)!.length).toBeLessThan(
      result.sql.match(/SELECT/gi)!.length
    );
    expect(await comparePostgresSql(client, result.sql, result.presentation.sql)).toEqual({
      equivalent: true,
      reason: 'equal',
      differences: 0,
    });
  });

  it('observes both exact JOIN projections on the same governed PostgreSQL connection', async () => {
    const f = presentationFixture(lease.url);
    const before = await f.query.execute({ ...f.request, presentation: 'readable' }, f.context);
    expect(before.presentation).not.toHaveProperty('comparison');
    const result = await f.query.execute({ ...f.request, presentation: 'compare' }, f.context);
    if (result.presentation?.status !== 'rewritten' || !result.presentation.comparison)
      throw new Error('Missing native plans.');
    const { comparison, ...readable } = result.presentation;
    expect({ ...result, presentation: readable }).toEqual(before);
    expect(comparison.connectionRef.connectionId).toBe('local-postgres-proof');
    expect(comparison.scope.environmentId).toBe('dev');
    expect(comparison.original.sqlSha256).toBe(sha256HexUtf8(result.sql));
    expect(comparison.readable.sqlSha256).toBe(sha256HexUtf8(readable.sql));
    expect(comparison.original.sqlSha256).not.toBe(comparison.readable.sqlSha256);
    for (const plan of [comparison.original, comparison.readable]) {
      expect(plan.operators[0]?.totalCost).toBeGreaterThan(0);
      expect(plan.operators.filter((op) => op.kind.endsWith('Scan')).length).toBeGreaterThanOrEqual(
        2
      );
      expect(
        plan.operators.some((op) => op.kind.endsWith('Join') || op.kind === 'Nested Loop')
      ).toBe(true);
    }
    expect(JSON.stringify(comparison)).not.toMatch(
      /raw\.|orders|client_id|credential|Hash Cond|Filter/
    );
  });

  it('keeps the original query free of catalog IO and supports exact selected-relation scope', async () => {
    const f = presentationFixture(lease.url),
      read = vi.spyOn(f.reader, 'read');
    await f.query.execute(f.request, f.context);
    expect(read).not.toHaveBeenCalled();
    const result = await f.query.execute(
      { ...f.request, relationId: f.physicalRelationId, presentation: 'readable' },
      f.context
    );
    expect(result.relationId).toBe(f.physicalRelationId);
    expect(result.sql.replace(/\s+/g, ' ').trim()).toBe(
      'SELECT client_id, country FROM raw.client'
    );
    expect(result.presentation?.status).toBe('unchanged');
    expect(result.provenance.modelRefs).toBeUndefined();
    expect(read).toHaveBeenCalledWith(
      expect.objectContaining({ relations: [{ schema: 'raw', table: 'client' }] })
    );
  });

  it('projects an opaque view by name without certifying or expanding its definition', async () => {
    await client.query('alter table raw.client rename to client_base');
    try {
      await client.query(`create view raw.client as with active as (select client_id, country from raw.client_base)
        select client_id, country from active where country is not null`);
      const f = presentationFixture(lease.url);
      const validate = vi.spyOn(f.validator, 'execute');
      const result = await f.query.execute(
        { ...f.request, relationId: f.physicalRelationId, presentation: 'readable' },
        f.context
      );
      expect(result.sql.replace(/\s+/g, ' ').trim()).toBe(
        'SELECT client_id, country FROM raw.client'
      );
      expect(result.presentation).toMatchObject({
        status: 'retained',
        diagnostic: { code: 'view_definition_unsupported' },
      });
      expect(validate).not.toHaveBeenCalled();
    } finally {
      await client.query(
        'drop view if exists raw.client; alter table raw.client_base rename to client'
      );
    }
  });

  it('does not certify a custom comparison operator on the effective search path', async () => {
    await client.query(
      "create schema custom; create function custom.eq(text,text) returns boolean language sql immutable as 'select true'; create operator custom.= (leftarg=text,rightarg=text,function=custom.eq)"
    );
    const url = new URL(lease.url);
    url.searchParams.set('options', '-csearch_path=custom,pg_catalog,public');
    const reader = new PostgresSqlPresentationEvidenceReader({
      credentialResolver: { resolveCredential: async () => url.toString() },
    });
    const evidence = await reader.read({
      credentialRef: 'proof',
      database: url.pathname.slice(1),
      relations: [{ schema: 'raw', table: 'client' }],
    });
    expect(evidence?.resolvedColumns[0]?.columns).toEqual(['client_id', 'country']);
    expect(evidence).not.toHaveProperty('scalarSemantics');
  });

  it('rewrites real dbt-style same-database view references without inlining their definitions', async () => {
    await client.query('alter table raw.orders add column order_date date');
    await client.query(
      'create view public.clientes as select client_id,country from raw.client where client_id is not null; create view public.pedidos as select order_id,client_id,amount from raw.orders where amount is not null'
    );
    await seedSqlReadDataset(client, sqlReadDatasets[1]!);
    const database = new URL(lease.url).pathname.slice(1);
    const parsed = await parsePostgresTransformSqlStructure(
      `select p.order_id as order_id,c.client_id as client_id from "${database}".public.pedidos p join "${database}".public.clientes c on p.client_id=c.client_id where p.amount > 0`
    );
    if (parsed.status !== 'valid') throw new Error('Expected valid compiled dbt-style producer.');
    const f = presentationFixture(lease.url, parsed.ast);
    const original = await f.query.execute(f.request, f.context);
    const result = await f.query.execute({ ...f.request, presentation: 'readable' }, f.context);
    if (result.presentation?.status !== 'rewritten')
      throw new Error(JSON.stringify(result.presentation));
    expect(result.sql).toBe(original.sql);
    expect(result.presentation.sql.match(/select/gi)!.length).toBeLessThan(
      original.sql.match(/select/gi)!.length
    );
    expect(result.presentation.sql).toContain(`${database}.public.pedidos`);
    expect(result.presentation.sql).toContain(`${database}.public.clientes`);
    expect(result.presentation.sql).not.toContain('raw.orders');
    expect(await comparePostgresSql(client, original.sql, result.presentation.sql)).toEqual({
      equivalent: true,
      reason: 'equal',
      differences: 0,
    });
  });

  it.each([
    {
      barrier: 'a complete view with an unused volatile expression',
      setup:
        'create view public.volatile_orders as select order_id,client_id,random() as unused from raw.orders',
      sql: 'select order_id,client_id from public.volatile_orders',
      retainedSql: 'public.volatile_orders',
      code: 'view_definition_unsupported',
    },
    {
      barrier: 'a referenced non-primitive column before pruning an unused producer output',
      setup: 'alter table raw.orders add column order_date date',
      sql: 'select order_id,client_id,order_date as unused from raw.orders',
      retainedSql: 'order_date',
      code: 'unsupported_shape',
    },
  ])('retains $barrier', async ({ setup, sql, retainedSql, code }) => {
    await client.query(setup);
    const parsed = await parsePostgresTransformSqlStructure(sql);
    if (parsed.status !== 'valid') throw new Error('Expected valid SELECT.');
    const f = presentationFixture(lease.url, parsed.ast);
    const result = await f.query.execute({ ...f.request, presentation: 'readable' }, f.context);
    expect(result.presentation).toMatchObject({
      status: 'retained',
      diagnostic: { code },
    });
    expect(result.sql).toContain(retainedSql);
  });

  it('compacts a canonical JOIN carrying dates while preserving row cast results and errors', async () => {
    await seedSqlReadDataset(client, sqlReadDatasets[0]!);
    await client.query(`
      alter table raw.orders add column order_date date;
      insert into raw.orders (order_id, order_date)
        values ('2', date '2025-01-03'), ('2', date '2025-01-03'), ('4', null);
      insert into raw.items (value) values (2), (2), (null)
    `);
    const sql = `select q.day, q.value from (
      select o.order_date as day, i.value
      from (select order_id, order_date from raw.orders) o
      left join (select value from raw.items) i on o.order_id::bigint = i.value
    ) q`;
    const parsed = await parsePostgresTransformSqlStructure(sql);
    if (parsed.status !== 'valid') throw new Error('Expected generated SQL fixture to parse.');
    const f = presentationFixture(lease.url);
    const result = await f.presentation.execute(
      {
        scope: { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' },
        connectionRef: f.externalProducers.values().next().value!.connection,
        ast: parsed.ast,
        sql,
        generatedFromSubstrait: true,
      },
      f.context
    );
    if (result.status !== 'rewritten') throw new Error(JSON.stringify(result));
    expect(result.sql.match(/\bselect\b/gi)).toHaveLength(1);
    expect(result.sql).toMatch(/LEFT JOIN raw\.items AS i ON CAST\(o\.order_id AS bigint\)/i);
    expect(await comparePostgresSql(client, sql, result.sql)).toEqual({
      equivalent: true,
      reason: 'equal',
      differences: 0,
    });
    expect((await client.query(result.sql)).rowCount).toBe(5);
    await client.query("insert into raw.orders (order_id) values ('invalid')");
    const observed = await f.presentation.execute(
      {
        scope: { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' },
        connectionRef: f.externalProducers.values().next().value!.connection,
        ast: parsed.ast,
        sql,
        generatedFromSubstrait: true,
        comparePlans: true,
      },
      f.context
    );
    expect(observed).toMatchObject({
      status: 'rewritten',
      comparison: { original: { sqlSha256: sha256HexUtf8(sql) } },
    });
    for (const statement of [sql, result.sql]) {
      await expect(client.query(statement)).rejects.toMatchObject({ code: '22P02' });
    }
  });

  it('retains security-barrier views, missing addresses and row-security tables without partial evidence', async () => {
    await client.query(
      'create view raw.client_view with (security_barrier=true) as select client_id, country from raw.client; alter table raw.items enable row level security'
    );
    const f = presentationFixture(lease.url);
    for (const table of ['client_view', 'missing', 'items'])
      expect(
        await f.reader.read({
          credentialRef: 'proof-credential',
          database: new URL(lease.url).pathname.slice(1),
          relations: [{ schema: 'raw', table }],
        })
      ).toBeNull();
  });

  it('does not certify a custom implicit cast even when its type is outside the admitted profile', async () => {
    await client.query(
      "create schema cast_proof; create type cast_proof.box as (value text); create function cast_proof.to_box(text) returns cast_proof.box language sql immutable as 'select row($1)::cast_proof.box'; create cast (text as cast_proof.box) with function cast_proof.to_box(text) as implicit"
    );
    const f = presentationFixture(lease.url);
    const evidence = await f.reader.read({
      credentialRef: 'proof-credential',
      database: new URL(lease.url).pathname.slice(1),
      relations: [{ schema: 'raw', table: 'client' }],
    });
    expect(evidence?.resolvedColumns[0]?.columns).toEqual(['client_id', 'country']);
    expect(evidence).not.toHaveProperty('scalarSemantics');
  });
  it('does not certify an inheritance tree from a parent-only catalog observation', async () => {
    await client.query(
      'create table raw.parent(id bigint); create table raw.child() inherits(raw.parent)'
    );
    const f = presentationFixture(lease.url);
    expect(
      await f.reader.read({
        credentialRef: 'proof-credential',
        database: new URL(lease.url).pathname.slice(1),
        relations: [{ schema: 'raw', table: 'parent' }],
      })
    ).toBeNull();
  });
});
