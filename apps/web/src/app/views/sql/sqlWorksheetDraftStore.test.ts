import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_PERMISSIONS, useAuthorizationStore } from '../../stores/authorizationStore';
import { initialSqlWorksheetLayout, configureSqlWorksheetLayout } from './sqlWorksheetLayout';
import {
  getSqlWorksheetDraft,
  retainSqlWorksheetDraft,
  readWorksheetLayout,
  retainWorksheetLayout,
  retainWorksheetSelection,
  readWorksheetSelection,
} from './sqlWorksheetDraftStore';
import { transferSqlWorksheetDraft } from './useSqlWorksheetDraft';
import { createSqlWorksheetState } from './sqlWorksheetState';

const address = { scopeKey: 'tenant/project/dev', surface: 'canvas' } as const;
const draft = { ...createSqlWorksheetState(), sql: 'SELECT 1' };

function publishPrincipal(principalId: string | null): void {
  useAuthorizationStore
    .getState()
    .setUserPermissions(
      { ...DEFAULT_USER_PERMISSIONS, canExecuteSql: true, canViewSqlHistory: true },
      principalId
    );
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

  it('retains the open sheet and undo slot only in their own session and scope', () => {
    publishPrincipal('author');
    const { scopeKey } = address;
    const sheet = { scopeKey, surface: 'sheet:scratch:1' } as const;
    const layout = configureSqlWorksheetLayout(initialSqlWorksheetLayout, { type: 'newSheet' });
    const selection = {
      selectionStartLineNumber: 1,
      selectionStartColumn: 2,
      positionLineNumber: 1,
      positionColumn: 5,
    };
    retainWorksheetLayout(scopeKey, 'author', layout);
    retainSqlWorksheetDraft(sheet, 'author', draft);
    retainWorksheetSelection(sheet, 'author', selection);
    expect(readWorksheetLayout(scopeKey)).toEqual(layout);
    expect(readWorksheetLayout('another')).toEqual(initialSqlWorksheetLayout);
    expect(readWorksheetSelection(sheet)).toEqual(selection);
    expect(readWorksheetSelection(address)).toBeUndefined();
    const closed = configureSqlWorksheetLayout(layout, { type: 'close', id: 'scratch:1' });
    retainWorksheetLayout(scopeKey, 'author', closed);
    expect(getSqlWorksheetDraft(sheet)?.fields.sql).toEqual(draft.sql);
    retainWorksheetLayout(scopeKey, 'author', initialSqlWorksheetLayout);
    expect(getSqlWorksheetDraft(sheet)).toBeUndefined();
    expect(readWorksheetSelection(sheet)).toBeUndefined();
    retainWorksheetLayout(scopeKey, 'author', layout);
    publishPrincipal('other');
    retainWorksheetLayout(scopeKey, 'author', layout);
    expect(readWorksheetLayout(scopeKey)).toEqual(initialSqlWorksheetLayout);
  });

  it('drops protected tabs and their undo entry on revocation, keeping ordinary drafts separate', () => {
    publishPrincipal('author');
    const { scopeKey } = address;
    const history = { scopeKey, surface: 'sheet:execution:run' } as const;
    const opened = configureSqlWorksheetLayout(initialSqlWorksheetLayout, {
      type: 'recover',
      executionId: 'run',
    });
    retainWorksheetLayout(scopeKey, 'author', opened);
    retainSqlWorksheetDraft(history, 'author', draft);
    retainSqlWorksheetDraft(address, 'author', draft);
    retainWorksheetLayout(
      scopeKey,
      'author',
      configureSqlWorksheetLayout(opened, { type: 'close', id: 'execution:run' })
    );
    useAuthorizationStore
      .getState()
      .setUserPermissions({ ...DEFAULT_USER_PERMISSIONS, canExecuteSql: true });
    expect(readWorksheetLayout(scopeKey).lastClosed).toBeUndefined();
    expect(getSqlWorksheetDraft(history)).toBeUndefined();
    expect(retainSqlWorksheetDraft(history, 'author', draft)).toBeUndefined();
    expect(getSqlWorksheetDraft(address)).toBeDefined();
    useAuthorizationStore.getState().setUserPermissions(DEFAULT_USER_PERMISSIONS);
    expect(getSqlWorksheetDraft(address)).toBeUndefined();
  });

  it('opens the primary sheet for explicit Canvas transfers and keeps the auxiliary draft', () => {
    publishPrincipal('author');
    const { scopeKey } = address;
    const sheet = { scopeKey, surface: 'sheet:scratch:1' } as const;
    retainWorksheetLayout(
      scopeKey,
      'author',
      configureSqlWorksheetLayout(initialSqlWorksheetLayout, { type: 'newSheet' })
    );
    retainSqlWorksheetDraft(sheet, 'author', draft);
    expect(
      transferSqlWorksheetDraft(scopeKey, 'author', { ...draft, sql: 'SELECT 2' }, () => true)
    ).toBe(true);
    expect(readWorksheetLayout(scopeKey).active).toBe('editor');
    expect(getSqlWorksheetDraft(sheet)?.fields.sql).toBe('SELECT 1');
    expect(getSqlWorksheetDraft({ scopeKey, surface: 'worksheet' })?.fields.sql).toBe('SELECT 2');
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
