/** Translate a PostgreSQL EXPLAIN pair into bounded estimates, dropping provider text at the adapter. */
import {
  POSTGRES_PLAN_OPERATOR_LIMIT,
  PostgresPlanObservationSchema,
  type PostgresPlanObservation,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import type { Client } from 'pg';
import { z } from 'zod';

export const POSTGRES_EXPLAIN_PREFIX = 'explain (format json) ';

const contextSql = `select pg_catalog.current_setting('server_version_num') as version,
  pg_catalog.transaction_timestamp() as observed_at,
  pg_catalog.current_setting('random_page_cost')::float8 as random_page_cost,
  pg_catalog.current_setting('seq_page_cost')::float8 as seq_page_cost`;

const nodeSchema = z.object({
  'Node Type': z.string(),
  'Total Cost': z.number(),
  'Plan Rows': z.number(),
  Plans: z.array(z.unknown()).max(POSTGRES_PLAN_OPERATOR_LIMIT).default([]),
});

function operators(root: unknown) {
  const pending = [{ node: root, depth: 0 }];
  const result = [];
  while (pending.length) {
    const { node, depth } = pending.pop()!;
    const parsed = nodeSchema.parse(node);
    result.push({
      depth,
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

async function observe(client: Pick<Client, 'query'>, sql: string) {
  const { rows } = await client.query<{ 'QUERY PLAN': unknown }>(POSTGRES_EXPLAIN_PREFIX + sql);
  const [{ Plan }] = z.tuple([z.object({ Plan: z.unknown() })]).parse(rows[0]?.['QUERY PLAN']);
  return {
    sqlSha256: sha256HexUtf8(sql),
    operators: operators(Plan),
    planSha256: sha256HexUtf8(jcsCanonicalize(Plan)),
  };
}

export async function observePostgresPlans(
  client: Pick<Client, 'query'>,
  original: string,
  readable: string
): Promise<PostgresPlanObservation> {
  const { rows } = await client.query<{
    version: string;
    observed_at: Date;
    random_page_cost: number;
    seq_page_cost: number;
  }>(contextSql);
  const context = rows[0];
  if (!context) throw new Error('Missing PostgreSQL planner context.');
  return PostgresPlanObservationSchema.parse({
    serverVersion: context.version,
    observedAt: context.observed_at.toISOString(),
    settings: { randomPageCost: context.random_page_cost, seqPageCost: context.seq_page_cost },
    original: await observe(client, original),
    readable: await observe(client, readable),
  });
}
