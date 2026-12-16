// @vitest-environment jsdom
/** Prove independent SQL controls require a real connection and resolve visible copy. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { fireEvent, within } from '@testing-library/dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTestQueryClient } from '../../../testing/reactQueryHarness';
import { createMockSessionContextPort } from '../../../testing/runsPortDoubles';
import {
  buildSourceObject,
  buildWarehouseSourceImportPort,
} from '../../components/SourceImportWizard.testHarness';
import { AppServicesProvider } from '../../services/AppServicesContext';
import type { IWarehouseSourceImportPort } from '../../ports/workspace';
import { SqlWorksheetSelectHelp } from './SqlWorksheetSelectHelp';
import type { ApplicationLanguage } from '../../stores/applicationLanguageStore';
import { SqlWorksheetToolbar, type SqlWorksheetToolbarProps } from './SqlWorksheetToolbar';
import { resolveSqlWorksheetCopy } from './sqlWorksheetCopy';
import type { SqlWorksheetConnection } from './sqlWorksheet.types';

let container: HTMLDivElement;
let root: Root;
const connections: readonly SqlWorksheetConnection[] = [
  { id: 'pg', name: 'Local warehouse', type: 'postgres', database: 'analytics' },
];
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function renderToolbar(
  overrides: Partial<SqlWorksheetToolbarProps> = {},
  language: ApplicationLanguage = 'en'
): void {
  const props: SqlWorksheetToolbarProps = {
    copy: resolveSqlWorksheetCopy(language),
    connections,
    connectionId: null,
    onConnectionChange: vi.fn(),
    busy: false,
    canRun: true,
    limit: 100,
    onLimitChange: vi.fn(),
    onRun: vi.fn(),
    onToggleExplorer: vi.fn(),
    actions: <span>File actions</span>,
    ...overrides,
  };
  act(() => root.render(<SqlWorksheetToolbar {...props} />));
}

it('keeps execution unavailable without a selected supported connection', () => {
  const run = vi.fn();
  renderToolbar({ onRun: run });
  const button = within(container).getByRole('button', { name: 'Run query' }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  const picker = container.querySelector('[data-slot="sql-worksheet-connection"]');
  expect(picker?.getAttribute('data-missing')).toBe('true');
  expect(picker?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  act(() => {
    fireEvent.click(button);
  });
  expect(run).not.toHaveBeenCalled();
  expect(within(container).getByText('File actions')).toBeDefined();
});

it('selects only existing supported connection identities and ignores foreign values', () => {
  const select = vi.fn();
  renderToolbar({ onConnectionChange: select });
  const picker = within(container).getByRole('combobox', { name: 'Connection' });
  fireEvent.change(picker, { target: { value: 'pg' } });
  expect(select).toHaveBeenCalledExactlyOnceWith('pg');
  const foreign = document.createElement('option');
  foreign.value = 'snow';
  picker.append(foreign);
  fireEvent.change(picker, { target: { value: 'snow' } });
  expect(select).toHaveBeenCalledTimes(1);
  expect(picker.querySelector('option[value="pg"]')).not.toBeNull();
});

it('exposes Spanish connection, limit and execution controls without a Model selection', () => {
  const run = vi.fn();
  renderToolbar({ connectionId: 'pg', onRun: run }, 'es');
  expect(within(container).getByRole('combobox', { name: 'Conexión' })).toBeDefined();
  const picker = container.querySelector('[data-slot="sql-worksheet-connection"]');
  expect(picker?.getAttribute('data-missing')).toBe('false');
  expect(picker?.querySelector('svg')).toBeNull();
  expect(within(container).getByRole('spinbutton', { name: 'Límite de filas' })).toBeDefined();
  const button = within(container).getByRole('button', { name: 'Ejecutar consulta' });
  act(() => {
    fireEvent.click(button);
  });
  expect(run).toHaveBeenCalledOnce();
});

it.each([
  { stop: 'exact relation', schema: 'raw', nextCursor: 'third', matches: 1 },
  { stop: 'repeated cursor', schema: 'another', nextCursor: 'second', matches: 0 },
])('follows the catalogue cursor and stops at $stop', async ({ schema, nextCursor, matches }) => {
  vi.useFakeTimers();
  const sessionContext = createMockSessionContextPort();
  const listSourceObjectCatalog = vi
    .fn<IWarehouseSourceImportPort['listSourceObjectCatalog']>()
    .mockResolvedValueOnce({
      kind: 'object-page',
      objects: [buildSourceObject({ database: 'analytics', schema: 'other', table: 'orders' })],
      truncated: true,
      nextCursor: 'second',
    })
    .mockResolvedValueOnce({
      kind: 'object-page',
      objects: [buildSourceObject({ database: 'analytics', schema, table: 'orders' })],
      truncated: true,
      nextCursor,
    });
  const cache = createTestQueryClient();
  const overrides = {
    sessionContext,
    warehouseSourceImport: buildWarehouseSourceImportPort({ listSourceObjectCatalog }),
  };
  act(() =>
    root.render(
      <QueryClientProvider client={cache}>
        <AppServicesProvider overrides={overrides}>
          <SqlWorksheetSelectHelp
            scope={sessionContext.getWorkspaceScopeSnapshot()}
            scopeKey="workspace"
            connection={connections[0]!}
            relation={{ schema: 'raw', name: 'orders', sql: '"raw"."orders"' }}
            rejected={false}
            copy={resolveSqlWorksheetCopy('en')}
            onChoose={vi.fn()}
          />
        </AppServicesProvider>
      </QueryClientProvider>
    )
  );
  act(() => within(container).getByText('Complete SELECT').click());
  for (let page = 0; page < 2; page++) {
    await act(async () => {
      await vi.runAllTimersAsync();
    });
  }
  expect(within(container).queryAllByText('SELECT "order_id"')).toHaveLength(matches);
  expect(listSourceObjectCatalog).toHaveBeenCalledTimes(2);
  expect(listSourceObjectCatalog).toHaveBeenLastCalledWith('pg', {
    kind: 'name-search',
    name: 'orders',
    limit: 50,
    cursor: 'second',
  });
});
