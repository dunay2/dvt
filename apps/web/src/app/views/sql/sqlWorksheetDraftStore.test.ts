import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_PERMISSIONS, useAuthorizationStore } from '../../stores/authorizationStore';
import { getSqlWorksheetDraft, retainSqlWorksheetDraft } from './sqlWorksheetDraftStore';
import { createSqlWorksheetState } from './sqlWorksheetState';

const address = { scopeKey: 'tenant/project/dev', surface: 'canvas' } as const;
const draft = { ...createSqlWorksheetState(), sql: 'SELECT 1' };

function publishPrincipal(principalId: string | null): void {
  useAuthorizationStore.getState().setUserPermissions(DEFAULT_USER_PERMISSIONS, principalId);
}

describe('SQL draft retention', () => {
  afterEach(() => {
    publishPrincipal(null);
    vi.useRealTimers();
  });

  it('keeps only editable fields for the current editor and workspace', () => {
    publishPrincipal('author');
    retainSqlWorksheetDraft(address, 'author', draft);
    expect(getSqlWorksheetDraft(address)?.fields).toEqual({
      sql: draft.sql,
      connectionId: draft.connectionId,
      limit: draft.limit,
      insertions: [],
    });
    expect(getSqlWorksheetDraft({ ...address, scopeKey: 'tenant/project/prod' })).toBeUndefined();
    expect(getSqlWorksheetDraft({ ...address, surface: 'worksheet' })).toBeUndefined();
  });

  it('clears drafts on identity change and ignores the old editor', () => {
    publishPrincipal('author');
    retainSqlWorksheetDraft(address, 'author', draft);
    publishPrincipal('other');
    expect(retainSqlWorksheetDraft(address, 'author', draft)).toBeUndefined();
    expect(getSqlWorksheetDraft(address)).toBeUndefined();
  });

  it('updates the saved time only when a draft field changes', () => {
    publishPrincipal('author');
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    retainSqlWorksheetDraft(address, 'author', draft);

    vi.setSystemTime(2000);
    expect(retainSqlWorksheetDraft(address, 'author', { ...draft })).toBe(1000);
    expect(
      retainSqlWorksheetDraft(address, 'author', { ...draft, connectionId: 'warehouse' })
    ).toBe(2000);
  });
});
