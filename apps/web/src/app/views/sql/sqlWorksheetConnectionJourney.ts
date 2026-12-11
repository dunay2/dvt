/** Route handoff for a connection created in the query's existing workspace. */
import { z } from 'zod';
import { getSqlWorksheetDraft, retainSqlWorksheetDraft } from './sqlWorksheetDraftStore';
import { createSqlWorksheetState } from './sqlWorksheetState';

const request = z.object({ kind: z.literal('sql-add-connection'), scopeKey: z.string() });

export function sqlConnectionRequest(scopeKey: string): z.infer<typeof request> {
  return { kind: 'sql-add-connection', scopeKey };
}

export function isSqlConnectionRequest(state: unknown, scopeKey: string): boolean {
  return request.safeParse(state).data?.scopeKey === scopeKey;
}

export function selectConnectionForSqlDraft(
  scopeKey: string,
  principalId: string | null,
  connectionId: string
): void {
  const address = { scopeKey, surface: 'worksheet' } as const;
  const draft = getSqlWorksheetDraft(address)?.fields ?? createSqlWorksheetState();
  retainSqlWorksheetDraft(address, principalId, { ...draft, connectionId });
}
