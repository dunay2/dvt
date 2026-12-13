/** Bind the retained buffer to the current editor and publish committed edits before navigation. */
import { useLayoutEffect, useState } from 'react';
import { configureSqlWorksheetLayout } from './sqlWorksheetLayout';
import {
  readWorksheetLayout,
  retainWorksheetLayout,
  getSqlWorksheetDraft,
  retainSqlWorksheetDraft,
  type SqlDraftSurface,
  type SqlWorksheetDraftFields,
} from './sqlWorksheetDraftStore';

export function useSqlWorksheetDraft(
  scopeKey: string,
  surface: SqlDraftSurface | undefined,
  principalId: string | null,
  { sql, connectionId, limit, insertions }: SqlWorksheetDraftFields
): number | undefined {
  const [savedAt, setSavedAt] = useState<number>();
  useLayoutEffect(() => {
    if (surface == null) return;
    const address = { scopeKey, surface };
    const fields = { sql, connectionId, limit, insertions };
    setSavedAt(retainSqlWorksheetDraft(address, principalId, fields));
  }, [scopeKey, surface, principalId, sql, connectionId, limit, insertions]);
  return surface != null && sql.trim() ? savedAt : undefined;
}

export function transferSqlWorksheetDraft(
  scopeKey: string,
  principalId: string | null,
  fields: SqlWorksheetDraftFields,
  confirmReplacement: () => boolean
): boolean {
  const destination = { scopeKey, surface: 'worksheet' } as const;
  const previousSql = getSqlWorksheetDraft(destination)?.fields.sql;
  const needsConfirmation = Boolean(previousSql) && previousSql !== fields.sql;
  if (needsConfirmation && !confirmReplacement()) return false;
  if (retainSqlWorksheetDraft(destination, principalId, fields) == null) return false;
  const next = configureSqlWorksheetLayout(readWorksheetLayout(scopeKey), {
    type: 'open',
    id: 'editor',
  });
  retainWorksheetLayout(scopeKey, principalId, next);
  return true;
}
