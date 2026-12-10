// @vitest-environment jsdom
/** Show captured execution facts and distinguish current rows from history-only metadata. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { fireEvent, within } from '@testing-library/dom';
import { WorkspaceSqlExecutionSchema } from '@dvt/contracts';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SqlWorksheetResults } from './SqlWorksheetResults';
import { SqlWorksheetExecutionDetails } from './SqlWorksheetExecutionDetails';
import { buildSqlWorksheetTestResponse } from './sqlWorksheet.test-fixtures';
import { resolveSqlWorksheetCopy } from './sqlWorksheetCopy';

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function render(overrides: Partial<Parameters<typeof SqlWorksheetResults>[0]> = {}): void {
  const response = buildSqlWorksheetTestResponse();
  const props: Parameters<typeof SqlWorksheetResults>[0] = {
    execution: response.execution,
    result: response.result ?? null,
    busy: false,
    stale: false,
    failure: null,
    copy: resolveSqlWorksheetCopy('en'),
    ...overrides,
  };
  const { execution } = props;
  const executionDetails =
    execution == null ? null : (
      <SqlWorksheetExecutionDetails
        execution={execution}
        hasResult={props.result != null}
        copy={props.copy}
        locale="en"
      />
    );
  act(() => root.render(<SqlWorksheetResults {...props} executionDetails={executionDetails} />));
}

async function openDetails(name: string): Promise<HTMLElement> {
  const trigger = within(container).getByRole('button', { name });
  await act(() => fireEvent.click(trigger));
  return within(document.body).getByRole('dialog', { name: 'Execution details' });
}

it('shows result cells and exposes captured execution metadata on demand', async () => {
  render({ stale: true });
  const view = within(container);
  expect(view.getByRole('table', { name: 'Results' })).toBeDefined();
  expect(view.getByRole('cell', { name: '1' })).toBeDefined();
  expect(view.queryByText('125 ms')).toBeNull();
  expect(view.queryByText('principal')).toBeNull();
  expect(
    view.getByText('The buffer or connection has changed since this execution.')
  ).toBeDefined();
  const details = within(await openDetails('Execution details'));
  expect(details.getByText('125 ms')).toBeDefined();
  expect(details.getByText('principal')).toBeDefined();
  expect(details.queryByText('Rows')).toBeNull();
});

it('hides the historical row notice until details are opened', async () => {
  const { execution } = buildSqlWorksheetTestResponse();
  render({
    result: null,
    execution: WorkspaceSqlExecutionSchema.parse({ ...execution, truncated: true }),
  });
  const view = within(container);
  expect(view.queryByRole('table')).toBeNull();
  expect(view.queryByText('Run this SQL again to see rows.')).toBeNull();
  const details = within(await openDetails('Restored query. Execution details'));
  expect(details.getByText('Run this SQL again to see rows.')).toBeDefined();
  expect(details.getByText('The result was limited; additional rows may exist.')).toBeDefined();
  expect(details.getByText('Succeeded')).toBeDefined();
  expect(details.getByText('Rows')).toBeDefined();
});

it('presents failure and truncation facts independently of transport availability', () => {
  const execution = buildSqlWorksheetTestResponse().execution;
  render({
    execution: {
      ...execution,
      status: 'failed',
      rowCount: 0,
      truncated: false,
      columns: [],
      error: { code: 'query_failed', message: 'relation missing' },
    },
    result: null,
  });
  expect(within(container).getByRole('alert').textContent).toBe('relation missing');
  render({ execution: { ...execution, status: 'succeeded', truncated: true }, failure: 'denied' });
  const summary = container.querySelector('[data-slot="data-sample-summary"]');
  expect(summary?.textContent).toContain('More rows available');
  expect(within(container).getByRole('alert').textContent).toBe(
    'You do not have permission to execute SQL in this workspace.'
  );
});
