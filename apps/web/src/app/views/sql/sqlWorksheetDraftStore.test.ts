import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_USER_PERMISSIONS, useAuthorizationStore } from '../../stores/authorizationStore';
import { getSqlWorksheetDraft, retainSqlWorksheetDraft } from './sqlWorksheetDraftStore';
import { createSqlWorksheetState } from './sqlWorksheetState';

const address = { scopeKey: 'tenant/project/dev', surface: 'canvas' } as const;
const draft = { ...createSqlWorksheetState(), sql: 'SELECT 1' };

function publishPrincipal(principalId: string | null): void {
  useAuthorizationStore.getState().setUserPermissions(DEFAULT_USER_PERMISSIONS, principalId);
}

describe('SQL draft retention', () => {
  afterEach(() => publishPrincipal(null));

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
});
