/** Physical view evidence is scoped to the disposable warehouse, independent of definition admission. */
import { createRequire } from 'node:module';

import { canvasPostgresPlanSubject } from '@dvt/contracts';
import { projectSubstraitProducerGraph } from '@dvt/postgres-projection';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { parsePostgresTransformSqlStructure } from '../../../src/application/services/postgresTransformSqlPolicy.js';

import { createSqlReadTables } from './fixtures.js';
import { categorySources } from './groupedSelect.fixtures.js';
import { compileModelSource } from './modelSqlSourceEquivalence.fixtures.js';
import { comparePostgresSql } from './oracle.js';
import { presentationFixture } from './presentation.fixtures.js';

type Lease = Readonly<{ url: string; dispose(): Promise<void> }>;
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../../scripts/disposable-postgres-database.cjs'
) as { allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease> };
const adminUrl = process.env.DVT_PG_URL;

const nested = `SELECT q.c2 AS "Día", q.c0 AS id, q.c1 AS importe
  FROM (SELECT id AS c0, amount AS c1, sold_on AS c2 FROM raw.report) q`;

describe.skipIf(adminUrl === undefined)('Native outer projection of a PostgreSQL view', () => {
  let lease: Lease, client: Client;
  beforeAll(async () => {
    if (adminUrl === undefined) throw new Error('Native PostgreSQL URL is required.');
    lease = await allocateDisposablePostgresDatabase(adminUrl, 'sqlread_4510');
    client = new Client({ connectionString: lease.url });
    await client.connect();
    await createSqlReadTables(client);
    await client.query(`
      ALTER TABLE raw.client RENAME TO client_base;
      CREATE VIEW raw.client AS WITH active AS (SELECT client_id, country FROM raw.client_base)
        SELECT client_id, country FROM active WHERE country IS NOT NULL;
      CREATE TABLE raw.lines (id bigint, units integer, sold_on date);
      INSERT INTO raw.lines VALUES (1, 21, '2026-01-03'), (1, 21, '2026-01-03'), (2, NULL, NULL);
      CREATE VIEW raw.priced AS WITH priced AS (
        SELECT id, (units * 2.5)::numeric(14,2) AS amount, sold_on FROM raw.lines
      ) SELECT id, amount, sold_on FROM priced;
      CREATE VIEW raw.report AS SELECT id, amount, sold_on FROM raw.priced;
      CREATE VIEW raw.first_view AS SELECT id FROM raw.lines;
      CREATE VIEW raw.second_view AS SELECT id FROM raw.first_view;
      CREATE OR REPLACE VIEW raw.first_view AS SELECT id FROM raw.second_view;
      CREATE VIEW raw.restricted WITH (security_barrier=true) AS SELECT id FROM raw.lines;
      CREATE VIEW raw.nested_restricted AS SELECT id FROM raw.restricted;
    `);
  });
  afterAll(async () => {
    try {
      await client?.end();
    } finally {
      await lease?.dispose();
    }
  });

  it('identifies direct generated columns without certifying the internal CTE or planning the query', async () => {
    const f = presentationFixture(lease.url);
    const validate = vi.spyOn(f.validator, 'execute');
    const request = { ...f.request, relationId: f.physicalRelationId };
    const original = await f.query.execute(request, f.context);
    const result = await f.query.execute({ ...request, presentation: 'readable' }, f.context);
    expect(result.sql.replace(/\s+/g, ' ').trim()).toBe(
      'SELECT client_id, country FROM raw.client'
    );
    expect(result).toEqual({
      ...original,
      presentation: { status: 'view_projection', sql: original.sql, steps: [] },
    });
    expect(canvasPostgresPlanSubject(result)).toEqual(canvasPostgresPlanSubject(original));
    const compared = await f.query.execute({ ...request, presentation: 'compare' }, f.context);
    expect(compared.presentation).toMatchObject({
      status: 'retained',
      diagnostic: { code: 'view_definition_unsupported' },
    });
    expect(validate).not.toHaveBeenCalled();
  });

  it('keeps the four decimal conversions and the day key of a materialized 18-field Model', async () => {
    const f = presentationFixture(lease.url);
    const validate = vi.spyOn(f.validator, 'execute');
    const [sales] = await categorySources(client);
    await client.query(`
      CREATE TABLE raw.sales_stage AS SELECT * FROM pg_temp.staged_sales_lines;
      CREATE VIEW raw.staged_sales_lines AS WITH lines AS (SELECT * FROM raw.sales_stage) SELECT * FROM lines;
    `);
    const connectionRef = f.externalProducers.values().next().value!.connection;
    const sourceRef = {
      ...sales!.source.sourceRef,
      connectionRef,
      sourceObjectId: 'relation/proof/raw/staged_sales_lines',
    };
    const source = { names: ['raw', 'staged_sales_lines'], sourceRef };
    const document = await compileModelSource('SELECT * FROM staged_sales_lines', {
      inputs: [{ ...sales!, source }],
    });
    const { ast, sql } = await projectSubstraitProducerGraph({
      targetId: 'model',
      documents: new Map([['model', document]]),
      edges: [{ sourceId: sales!.nodeId, targetId: 'model' }],
      sources: new Map([[sales!.nodeId, sourceRef]]),
      materializeOutput: true,
    });
    expect(sql.match(/numeric\(/gi)).toHaveLength(4);
    expect(sql).toContain('day_key::text');
    const result = await f.presentation.execute(
      {
        scope: { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' },
        connectionRef,
        ast,
        sql,
        generatedFromSubstrait: true,
      },
      f.context
    );
    expect(result).toEqual({ status: 'view_projection', sql, steps: [] });
    expect((await client.query(sql)).fields).toHaveLength(18);
    expect(validate).not.toHaveBeenCalled();
  });

  it('fuses aliases over a nested view, preserving labels, typmods, NULLs and duplicate rows', async () => {
    const f = presentationFixture(lease.url);
    const validate = vi.spyOn(f.validator, 'execute');
    const parsed = await parsePostgresTransformSqlStructure(nested);
    if (parsed.status !== 'valid') throw new Error('Expected generated SQL fixture to parse.');
    const input = {
      scope: { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' },
      connectionRef: f.externalProducers.values().next().value!.connection,
      ast: parsed.ast,
      sql: nested,
      generatedFromSubstrait: true,
    };
    const result = await f.presentation.execute(input, f.context);
    if (result.status !== 'view_projection') throw new Error(JSON.stringify(result));
    expect(result.steps).toEqual([{ rule: 'SQLREAD1.PROJECTION_FUSION', path: '$' }]);
    expect(result.sql.match(/\bselect\b/gi)).toHaveLength(1);
    expect(result.sql).toContain('raw.report');
    expect(result.sql).not.toMatch(/raw\.(priced|lines)|\bc[012]\b/);
    expect(await comparePostgresSql(client, nested, result.sql)).toEqual({
      equivalent: true,
      reason: 'equal',
      differences: 0,
    });
    expect((await client.query(result.sql)).rowCount).toBe(3);
    expect(await f.presentation.prepare(input, f.context)).toMatchObject({ status: 'retained' });
    expect(validate).not.toHaveBeenCalled();
  });

  it.each(['first_view', 'nested_restricted'])('does not simplify through %s', async (table) => {
    const f = presentationFixture(lease.url);
    const sql = 'SELECT q.c0 AS id FROM (SELECT id AS c0 FROM raw.' + table + ') q';
    const parsed = await parsePostgresTransformSqlStructure(sql);
    if (parsed.status !== 'valid') throw new Error('Expected a direct projection fixture.');
    const validate = vi.spyOn(f.validator, 'execute');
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
    expect(result.status).toBe('retained');
    expect(validate).not.toHaveBeenCalled();
  });
});
