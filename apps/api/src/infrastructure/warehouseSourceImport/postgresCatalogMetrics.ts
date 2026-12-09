import type { Client } from 'pg';
import { z } from 'zod';

import {
  parseOptionalNonNegativeInteger,
  toPostgresQualifiedTableName,
  type PostgresTableDiscoveryRow,
} from './postgresCatalogRelation.js';
import type { PostgresRowCountEvidence } from './postgresSourceObjectMetricEvidence.js';

type PostgresByteSizeRow = {
  readonly byte_size: number | string | null;
};

type PostgresRowCountRow = {
  readonly row_count: number | string | null;
};

type PostgresExplainRow = Readonly<Record<'QUERY PLAN', unknown>>;

const EXACT_ROW_COUNT_TIMEOUT_MS = 2000;
async function loadPostgresExactRowCount(
  client: Pick<Client, 'query'>,
  row: PostgresTableDiscoveryRow
): Promise<PostgresRowCountEvidence | null> {
  try {
    await client.query(`set statement_timeout = '${EXACT_ROW_COUNT_TIMEOUT_MS}ms'`);
    const result = await client.query<PostgresRowCountRow>(
      `select count(*)::bigint as row_count from ${toPostgresQualifiedTableName(row)}`
    );
    const rowCount = parseOptionalNonNegativeInteger(result.rows[0]?.row_count);
    return rowCount === undefined
      ? null
      : {
          value: rowCount,
          provenance: 'measured',
          method: 'data-scan',
          confidence: 'exact',
        };
  } catch (_error) {
    return null;
  } finally {
    await client.query('reset statement_timeout').catch(() => undefined);
  }
}

export async function loadPostgresRelationByteSize(
  client: Pick<Client, 'query'>,
  row: PostgresTableDiscoveryRow
): Promise<number | null> {
  try {
    const relationName = toPostgresQualifiedTableName(row);
    const result = await client.query<PostgresByteSizeRow>(
      `select pg_total_relation_size(${quotePostgresLiteral(relationName)}::regclass)::bigint as byte_size`
    );
    return parseOptionalNonNegativeInteger(result.rows[0]?.byte_size) ?? null;
  } catch (_error) {
    return null;
  }
}

function resolvePostgresStatisticsRowCount(
  value: number | string | null
): PostgresRowCountEvidence | null {
  const rowCount = parseOptionalNonNegativeInteger(value);
  return rowCount === undefined
    ? null
    : {
        value: rowCount,
        provenance: 'estimated',
        method: 'provider-statistics',
        confidence: 'medium',
      };
}

async function loadPostgresPlanRowCount(
  client: Pick<Client, 'query'>,
  row: PostgresTableDiscoveryRow
): Promise<PostgresRowCountEvidence | null> {
  try {
    const result = await client.query<PostgresExplainRow>(
      `explain (format json) select * from ${toPostgresQualifiedTableName(row)}`
    );
    const rowCount = parsePostgresExplainRowCount(result.rows[0]?.['QUERY PLAN']);
    return rowCount === undefined
      ? null
      : {
          value: rowCount,
          provenance: 'estimated',
          method: 'query-plan',
          confidence: 'low',
        };
  } catch (_error) {
    return null;
  }
}

function quotePostgresLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

const planEstimate = z.array(z.object({ Plan: z.object({ 'Plan Rows': z.unknown() }) }));
function parsePostgresExplainRowCount(value: unknown): number | undefined {
  const result = planEstimate.safeParse(value);
  return result.success
    ? parseOptionalNonNegativeInteger(result.data[0]?.Plan['Plan Rows'])
    : undefined;
}

export async function estimateCatalogRowCount(
  client: Pick<Client, 'query'>,
  row: PostgresTableDiscoveryRow,
  allowExact: boolean
): Promise<PostgresRowCountEvidence | null> {
  const statistics = resolvePostgresStatisticsRowCount(row.row_count);
  if (statistics !== null) return statistics;
  const estimate = await loadPostgresPlanRowCount(client, row);
  if (estimate !== null || !allowExact) return estimate;
  return loadPostgresExactRowCount(client, row);
}
