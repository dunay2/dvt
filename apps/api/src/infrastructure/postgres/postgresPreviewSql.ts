/** Render exactly the same ordered page and truncation sentinel on all PostgreSQL Preview paths. */
import { PostgresIdentifierV1Schema } from '@dvt/contracts';

import {
  CanvasTransformDataSampleUnavailableError,
  type CanvasTransformDataSampleProbeInput,
} from '../../application/ports/canvasTransformDataSample.js';

import { quotePostgresIdentifier } from './postgresAuthorizedSourceObject.js';

const sortClauses = new Map([
  ['ASC:FIRST', 'ASC NULLS FIRST'],
  ['ASC:LAST', 'ASC NULLS LAST'],
  ['DESC:FIRST', 'DESC NULLS FIRST'],
  ['DESC:LAST', 'DESC NULLS LAST'],
]);

type SampleOrder = NonNullable<CanvasTransformDataSampleProbeInput['orderBy']>[number];

function sortKey({ name, direction, nulls }: SampleOrder): string {
  const clause = sortClauses.get(`${direction}:${nulls}`);
  if (!clause || !PostgresIdentifierV1Schema.safeParse(name).success)
    throw new CanvasTransformDataSampleUnavailableError('query_failed');
  return `${quotePostgresIdentifier(name)} ${clause}`;
}

export function sampleSql(
  projectedSql: string,
  orderBy: readonly SampleOrder[] | undefined
): string {
  const order = orderBy?.length ? ' order by ' + orderBy.map(sortKey).join(', ') : '';
  return `select * from (
${withoutTrailingSemicolon(projectedSql)}
) as dvt_transform_preview${order} limit $1`;
}

function withoutTrailingSemicolon(sql: string): string {
  return sql.trim().replace(/;\s*$/, '');
}
