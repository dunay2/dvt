// @vitest-environment jsdom
/** Recover only the selected opaque execution and keep denied history undisclosed. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { fireEvent, within } from '@testing-library/dom';
import type { WorkspaceSqlExecution } from '@dvt/contracts';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SqlWorksheetHistory } from './SqlWorksheetHistory';
import {
  buildSqlWorksheetTestExecution,
  SQL_TEST_EXECUTION_ID,
} from './sqlWorksheet.test-fixtures';
import { resolveSqlWorksheetCopy } from './sqlWorksheetCopy';

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

function render(overrides: Partial<Parameters<typeof SqlWorksheetHistory>[0]> = {}): void {
  act(() =>
    root.render(
      <SqlWorksheetHistory
        executions={[buildSqlWorksheetTestExecution()]}
        loading={false}
        error={false}
        busy={false}
        canView
        hasMore={false}
        onMore={vi.fn()}
        onRestore={vi.fn()}
        copy={resolveSqlWorksheetCopy('en')}
        locale="en"
        {...overrides}
      />
    )
  );
}

it('recovers the exact execution identity and exposes SQL with connection, duration and actor', () => {
  const restore = vi.fn();
  render({ onRestore: restore });
  const view = within(container);
  expect(view.getByText('SELECT 1 AS total')).toBeDefined();
  expect(view.getByText('Succeeded').dataset['outcome']).toBe('succeeded');
  expect(view.getByText('125 ms')).toBeDefined();
  expect(view.getByText('Run by principal').getAttribute('title')).toBe('Run by principal');
  const button = view.getByRole('button', { name: `Restore SQL: ${SQL_TEST_EXECUTION_ID}` });
  fireEvent.click(button);
  fireEvent.doubleClick(button);
  expect(restore).toHaveBeenCalledExactlyOnceWith(SQL_TEST_EXECUTION_ID);
});

it('restores a history entry by double-clicking its SQL preview', () => {
  const restore = vi.fn();
  render({ onRestore: restore });
  const sql = within(container).getByText('SELECT 1 AS total');
  fireEvent.click(sql);
  expect(restore).not.toHaveBeenCalled();
  fireEvent.doubleClick(sql);
  expect(restore).toHaveBeenCalledExactlyOnceWith(SQL_TEST_EXECUTION_ID);
});

it.each([
  {
    sql: '/* Summary */\r\nSELECT \'-- literal\', "a/* name */" -- Note\nFROM example',
    comments: ['/* Summary */', '-- Note'],
  },
  {
    sql: "SELECT E'it\\'s -- literal', $body$/* literal */$body$, $$-- literal$$ /* Note */",
    comments: ['/* Note */'],
  },
  {
    sql: 'SELECT 1 /* Outer /* nested */ end */ -- Last',
    comments: ['/* Outer /* nested */ end */', '-- Last'],
  },
  {
    sql: 'SELECT 1 /* Unfinished',
    comments: ['/* Unfinished'],
  },
])('marks only SQL comments and preserves the original text for $sql', ({ sql, comments }) => {
  const execution = { ...buildSqlWorksheetTestExecution(), sql };
  render({ executions: [execution] });
  const preview = container.querySelector('pre');
  expect(preview?.textContent).toBe(sql);
  expect(Array.from(preview?.querySelectorAll('span') ?? [], (span) => span.textContent)).toEqual(
    comments
  );
});

it('does not disclose cached SQL or permit restore when history authorization is denied', () => {
  render({ canView: false });
  expect(within(container).queryByText('SELECT 1 AS total')).toBeNull();
  expect(within(container).queryByText('Run by principal')).toBeNull();
  expect(within(container).queryByRole('button')).toBeNull();
  expect(
    within(container).getByText('You do not have permission to view SQL execution history.')
  ).toBeDefined();
});

it('formats fractional duration with the same localized precision as current results', () => {
  const execution = { ...buildSqlWorksheetTestExecution(), durationMs: 60.11840000000666 };
  render({ executions: [execution], copy: resolveSqlWorksheetCopy('es'), locale: 'es' });
  expect(within(container).getByText('Completada')).toBeDefined();
  expect(within(container).getByText('60,12 ms')).toBeDefined();
  expect(within(container).getByText('Ejecutado por principal')).toBeDefined();
});

it.each([
  { rowCount: 0, truncated: false, label: '0 filas' },
  { rowCount: 1, truncated: false, label: '1 fila' },
  { rowCount: 100, truncated: true, label: '100 filas · límite alcanzado' },
])('shows $label for a successful SQL execution', ({ rowCount, truncated, label }) => {
  const execution: WorkspaceSqlExecution = {
    ...buildSqlWorksheetTestExecution(),
    status: 'succeeded',
    rowCount,
    truncated,
  };
  render({ executions: [execution], copy: resolveSqlWorksheetCopy('es'), locale: 'es' });
  expect(within(container).getByText(label)).toBeDefined();
});

it('shows who ran a failed query without presenting an empty result', () => {
  const execution: WorkspaceSqlExecution = {
    ...buildSqlWorksheetTestExecution(),
    principalId: 'ana',
    status: 'failed',
    rowCount: 0,
    truncated: false,
    columns: [],
    error: { code: 'sql_invalid', message: 'Invalid query' },
  };
  render({ executions: [execution], copy: resolveSqlWorksheetCopy('es'), locale: 'es' });
  const view = within(container);
  expect(view.getByText('Fallida').dataset['outcome']).toBe('failed');
  expect(view.getByText('Ejecutado por ana')).toBeDefined();
  expect(view.queryByText('0 filas')).toBeNull();
});

it('keeps the existing rows in place while history refreshes', () => {
  render();
  const view = within(container);
  const sql = view.getByText('SELECT 1 AS total');

  render({ loading: true });

  const history = view.getByRole('region', { name: 'Execution history' });
  expect(history.getAttribute('aria-busy')).toBe('true');
  expect(view.queryByRole('status')).toBeNull();
  expect(view.getByText('SELECT 1 AS total')).toBe(sql);
});

it('shows loading and empty feedback when history has no rows', () => {
  const view = within(container);
  render({ executions: [], loading: true });
  expect(view.getByRole('status').textContent).toBe('Loading…');

  render({ executions: [] });
  expect(view.queryByRole('status')).toBeNull();
  expect(view.getByText('No SQL executions have been recorded.')).toBeDefined();
});

it('keeps pagination explicit while a pending request prevents restoration', () => {
  const more = vi.fn();
  const restore = vi.fn();
  render({
    error: true,
    hasMore: true,
    busy: true,
    onMore: more,
    onRestore: restore,
  });
  const view = within(container);
  expect(view.getByRole('alert').textContent).toBe('Execution history could not be loaded.');
  fireEvent.click(view.getByRole('button', { name: 'Load more' }));
  fireEvent.click(view.getByRole('button', { name: `Restore SQL: ${SQL_TEST_EXECUTION_ID}` }));
  fireEvent.doubleClick(view.getByText('SELECT 1 AS total'));
  expect(more).toHaveBeenCalledOnce();
  expect(restore).not.toHaveBeenCalled();
});
