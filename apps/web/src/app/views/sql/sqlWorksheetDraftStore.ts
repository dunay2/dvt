/** Retain authored SQL in the authenticated browser tab, outside route lifetimes. */
import { shallow } from 'zustand/shallow';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import type { SqlWorksheetState } from './sqlWorksheetState';

export type SqlDraftSurface = 'canvas' | 'worksheet';
export type SqlWorksheetDraftFields = Pick<
  SqlWorksheetState,
  'sql' | 'connectionId' | 'limit' | 'insertions'
>;
type DraftAddress = Readonly<{ scopeKey: string; surface: SqlDraftSurface }>;
type DraftReceipt = Readonly<{ fields: SqlWorksheetDraftFields; savedAt: number }>;

const drafts = new Map<string, DraftReceipt>();
useAuthorizationStore.subscribe((current, previous) => {
  if (current.principalId !== previous.principalId) drafts.clear();
});

function draftKey({ scopeKey, surface }: DraftAddress): string {
  return JSON.stringify([scopeKey, surface]);
}

export function getSqlWorksheetDraft(address: DraftAddress): DraftReceipt | undefined {
  return drafts.get(draftKey(address));
}

export function retainSqlWorksheetDraft(
  address: DraftAddress,
  principalId: string | null,
  { sql, connectionId, limit, insertions }: SqlWorksheetDraftFields
): number | undefined {
  if (principalId == null || principalId !== useAuthorizationStore.getState().principalId)
    return undefined;
  const key = draftKey(address);
  const fields = { sql, connectionId, limit, insertions };
  const previous = drafts.get(key);
  if (previous && shallow(previous.fields, fields)) return previous.savedAt;
  const savedAt = Date.now();
  drafts.set(key, { fields, savedAt });
  return savedAt;
}
