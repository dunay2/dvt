import { describe, expect, it } from 'vitest';

import {
  canJoinSqlWorksheet,
  canSplitSqlWorksheet,
  configureSqlWorksheetLayout,
  initialSqlWorksheetLayout,
  type SqlWorksheetLayout,
  type SqlWorksheetLayoutAction,
} from './sqlWorksheetLayout';

function arrange(...actions: SqlWorksheetLayoutAction[]): SqlWorksheetLayout {
  return actions.reduce(configureSqlWorksheetLayout, initialSqlWorksheetLayout);
}

describe('SQL worksheet document layout', () => {
  it('only offers and applies a join for an active editor in a split layout', () => {
    const split = arrange({ type: 'split' });
    const history = arrange({ type: 'split' }, { type: 'open', id: 'history' });
    expect(canJoinSqlWorksheet(split)).toBe(true);
    expect(canSplitSqlWorksheet(history)).toBe(false);
    for (const layout of [initialSqlWorksheetLayout, history]) {
      expect(canJoinSqlWorksheet(layout)).toBe(false);
      expect(configureSqlWorksheetLayout(layout, { type: 'join' })).toBe(layout);
    }
  });

  it('creates a new sheet without splitting or replacing the main query', () => {
    const opened = arrange({ type: 'newSheet' });
    expect(opened.active).toBe('scratch:1');
    expect(opened.editors).toEqual(['scratch:1']);
    expect(opened.tabs.map((tab) => tab.id)).toEqual(['editor', 'scratch:1']);
  });

  it('retains the last auxiliary sheet, and purges protected history on revocation', () => {
    const closed = arrange({ type: 'newSheet' }, { type: 'close', id: 'scratch:1' });
    expect(closed.lastClosed?.id).toBe('scratch:1');
    expect(configureSqlWorksheetLayout(closed, { type: 'reopen' }).active).toBe('scratch:1');
    const revoked = arrange(
      { type: 'recover', executionId: 'r' },
      { type: 'close', id: 'execution:r' },
      { type: 'revokeHistory' }
    );
    expect(revoked.lastClosed).toBeUndefined();
  });

  it('can close and reopen the editor and activity tabs', () => {
    const closed = arrange(
      { type: 'open', id: 'history' },
      { type: 'open', id: 'metrics' },
      { type: 'close', id: 'editor' },
      { type: 'close', id: 'metrics' }
    );
    expect(closed.active).toBe('history');
    expect(closed.tabs.map((tab) => tab.id)).toEqual(['history']);
    const empty = configureSqlWorksheetLayout(closed, { type: 'close', id: 'history' });
    expect(empty.active).toBeNull();
    expect(configureSqlWorksheetLayout(empty, { type: 'open', id: 'editor' }).editors).toEqual([
      'editor',
    ]);
  });

  it('splits existing and new editors and keeps them open when returning to one pane', () => {
    const split = arrange(
      { type: 'recover', executionId: 'previous' },
      { type: 'select', id: 'editor' },
      { type: 'split' },
      { type: 'split' }
    );
    expect(split.editors).toEqual(['editor', 'execution:previous', 'scratch:1']);
    const single = configureSqlWorksheetLayout(split, { type: 'join' });
    expect(single.editors).toEqual(['scratch:1']);
    expect(single.tabs).toEqual(split.tabs);
  });

  it('closing a background editor preserves the focused document', () => {
    const layout = arrange(
      { type: 'split' },
      { type: 'split' },
      { type: 'close', id: 'scratch:1' }
    );
    expect(layout.active).toBe('scratch:2');
    expect(layout.editors).toEqual(['editor', 'scratch:2']);
  });

  it('removes all recovered documents when access is revoked', () => {
    const layout = arrange(
      { type: 'recover', executionId: 'previous' },
      { type: 'split' },
      { type: 'select', id: 'execution:previous' },
      { type: 'revokeHistory' }
    );
    expect(layout.active).toBe('editor');
    expect(layout.editors).toEqual(['editor']);
    expect(layout.tabs.map((tab) => tab.id)).toEqual(['editor']);
  });
});
