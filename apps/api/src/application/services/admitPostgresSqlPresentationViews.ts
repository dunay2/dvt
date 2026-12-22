/** Separate catalog closure from the stricter definition proof required for native planning. */
import { rewritePostgresSqlOnce } from '@dvt/postgres-projection';

import type {
  PostgresSqlPresentationEvidence,
  SqlPresentationRelation,
} from '../ports/postgresSqlPresentationEvidence.js';

import { parsePostgresTransformSqlStructure } from './postgresTransformSqlPolicy.js';

type View = NonNullable<PostgresSqlPresentationEvidence['viewDefinitions']>[number];
type Admission = 'native' | 'opaque' | 'invalid';

function key({ schema, table }: SqlPresentationRelation): string {
  return JSON.stringify([schema, table]);
}

/** A dependency must be observed before any of its consumers can be admitted. */
function completeClosure(
  columns: PostgresSqlPresentationEvidence['resolvedColumns'],
  views: readonly View[]
): boolean {
  const resolved = new Set(columns.map(key));
  const pending = new Map(views.map((view) => [key(view), view.dependencies.map(key)]));
  if (pending.size !== views.length) return false;
  for (const name of pending.keys()) {
    if (!resolved.delete(name)) return false;
  }
  while (pending.size > 0) {
    const before = pending.size;
    for (const [name, dependencies] of pending) {
      if (!dependencies.every((dependency) => resolved.has(dependency))) continue;
      resolved.add(name);
      pending.delete(name);
    }
    if (pending.size === before) return false;
  }
  return true;
}

export async function admitPostgresSqlPresentationViews(
  evidence: PostgresSqlPresentationEvidence
): Promise<Admission> {
  const views = evidence.viewDefinitions ?? [];
  if (!views.length) return 'native';
  if (!completeClosure(evidence.resolvedColumns, views)) return 'invalid';
  for (const view of views) {
    const parsed = await parsePostgresTransformSqlStructure(view.sql);
    if (
      parsed.status !== 'valid' ||
      rewritePostgresSqlOnce(parsed.ast, evidence).retained !== undefined
    )
      return 'opaque';
  }
  return 'native';
}
