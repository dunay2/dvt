/** Translate a PostgreSQL EXPLAIN observation into bounded estimates, dropping provider text at the adapter. */
import {
  POSTGRES_PLAN_OPERATOR_LIMIT,
  PostgresTargetPlanSchema,
  PostgresPlanSourceSchema,
  type PostgresTargetPlan,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import type { Client } from 'pg';
import { z } from 'zod';

import type { PostgresValidationRequest } from '../../application/ports/postgresTransformSqlValidation.js';

export const POSTGRES_EXPLAIN_PREFIX = 'explain (format json) ';

const contextSql = `select pg_catalog.current_setting('server_version_num') as version,
  pg_catalog.current_database() as database,
  pg_catalog.transaction_timestamp() as observed_at,
  pg_catalog.current_setting('random_page_cost')::float8 as random_page_cost,
  pg_catalog.current_setting('seq_page_cost')::float8 as seq_page_cost`;

const nodeSchema = z.object({
  'Relation Name': z.string().optional(),
  'Node Type': z.string(),
  'Total Cost': z.number(),
  'Plan Rows': z.number(),
  Plans: z.array(z.unknown()).max(POSTGRES_PLAN_OPERATOR_LIMIT).default([]),
});

function publicSource(name: string | undefined, allowed: readonly string[]) {
  if (!name || !allowed.includes(name)) return {};
  return PostgresPlanSourceSchema.safeParse(name).success ? { source: name } : {};
}

function operators(root: unknown, allowed: readonly string[]) {
  const pending = [{ node: root, depth: 0 }];
  const result = [];
  while (pending.length) {
    const { node, depth } = pending.pop()!;
    const parsed = nodeSchema.parse(node);
    result.push({
      depth,
      ...publicSource(parsed['Relation Name'], allowed),
      kind: parsed['Node Type'],
      estimatedRows: parsed['Plan Rows'],
      totalCost: parsed['Total Cost'],
    });
    if (result.length + pending.length + parsed.Plans.length > POSTGRES_PLAN_OPERATOR_LIMIT)
      throw new RangeError('Operator limit exceeded.');
    for (const child of parsed.Plans.reverse()) pending.push({ node: child, depth: depth + 1 });
  }
  return result;
}

async function observe(
  client: Pick<Client, 'query'>,
  sql: string,
  allowed: readonly string[] = []
) {
  const { rows } = await client.query<{ 'QUERY PLAN': unknown }>(POSTGRES_EXPLAIN_PREFIX + sql);
  const [{ Plan }] = z.tuple([z.object({ Plan: z.unknown() })]).parse(rows[0]?.['QUERY PLAN']);
  return {
    sqlSha256: sha256HexUtf8(sql),
    operators: operators(Plan, allowed),
    planSha256: sha256HexUtf8(jcsCanonicalize(Plan)),
  };
}

export async function observePostgresPlans(
  client: Pick<Client, 'query'>,
  { sql, comparisonSql, plan }: PostgresValidationRequest
): Promise<PostgresTargetPlan> {
  const context = await plannerContext(client, plan?.database);
  const allowed = plan?.sources;
  return PostgresTargetPlanSchema.parse({
    ...context,
    original: await observe(client, sql, allowed),
    ...(comparisonSql === undefined
      ? {}
      : { readable: await observe(client, comparisonSql, allowed) }),
  });
}

async function plannerContext(client: Pick<Client, 'query'>, database: string | undefined) {
  const { rows } = await client.query<{
    version: string;
    database: string;
    observed_at: Date;
    random_page_cost: number;
    seq_page_cost: number;
  }>(contextSql);
  const context = rows[0];
  if (!context) throw new Error('Missing PostgreSQL planner context.');
  if (database !== undefined && context.database !== database)
    throw new Error('PostgreSQL database changed.');
  return {
    serverVersion: context.version,
    observedAt: context.observed_at.toISOString(),
    settings: { randomPageCost: context.random_page_cost, seqPageCost: context.seq_page_cost },
  };
}
