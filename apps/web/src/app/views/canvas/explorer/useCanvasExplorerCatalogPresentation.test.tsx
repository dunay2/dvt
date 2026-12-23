// @vitest-environment jsdom
/** Prove project Explorer continuity across retained surfaces and scope replacement. */
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { fireEvent, screen } from '@testing-library/dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { createTestQueryClient } from '../../../../testing/reactQueryHarness';
import { createAppServicesTestOverrides } from '../../../../testing/appServicesTestDoubles';
import { AppServicesProvider } from '../../../services/AppServicesContext';
import type { AppServicesOverrides } from '../../../services/composition/appServices';
import {
  CanvasModelBrowserProvider,
  useCanvasModelBrowserPresentation,
} from '../CanvasModelBrowser';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { CanvasExplorerList } from './CanvasExplorerList';
import type { CanvasExplorerCatalogPresentation } from './CanvasExplorer.types';
import { useCanvasExplorerCatalogPresentation } from './useCanvasExplorerCatalogPresentation';
import { canvasModelNavigationScopeKey } from '../canvasModelNavigationPreference';

let root: Root;
let host: HTMLDivElement;
let activePresentation: CanvasExplorerCatalogPresentation | undefined;
let queryClient: QueryClient;
let services: AppServicesOverrides;
const items = [
  {
    id: 'orders',
    label: 'Orders',
    resourceKind: 'source' as const,
    details: [{ label: 'object' as const, value: 'raw.orders' }],
  },
  { id: 'customers', label: 'Customers' },
];
function Surface(): JSX.Element {
  const presentation = useCanvasModelBrowserPresentation()?.cataloguePresentation;
  activePresentation = presentation;
  const [surface, setSurface] = useState('canvas');
  return (
    <>
      <button onClick={() => setSurface('canvas')}>Canvas</button>
      <CanvasExplorerList
        key={surface}
        items={items}
        presentation={presentation}
        onSelect={setSurface}
      />
    </>
  );
}
function ScopedExplorer({
  projectId,
  canvasId,
}: {
  projectId: string;
  canvasId: string;
}): JSX.Element {
  const scopeKey = canvasModelNavigationScopeKey(
    { tenantId: 'tenant', projectId, environmentId: 'dev', targetAdapter: 'temporal' },
    canvasId
  );
  const cataloguePresentation = useCanvasExplorerCatalogPresentation(scopeKey!);
  return (
    <CanvasModelBrowserProvider
      active={true}
      navigation={{
        scopeKey,
        cataloguePresentation,
        mode: 'semantic',
        onBrowse: vi.fn(),
        onSelect: vi.fn(),
        contexts: [],
        selectContext: vi.fn(),
        cancelContext: vi.fn(),
      }}
    >
      <Surface />
    </CanvasModelBrowserProvider>
  );
}
function render(projectId = 'project', canvasId = 'canvas'): void {
  act(() =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <AppServicesProvider overrides={services}>
          <ScopedExplorer projectId={projectId} canvasId={canvasId} />
        </AppServicesProvider>
      </QueryClientProvider>
    )
  );
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useApplicationLanguageStore.setState({ language: 'en' });
  queryClient = createTestQueryClient();
  services = createAppServicesTestOverrides();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  queryClient.clear();
  host.remove();
  vi.unstubAllGlobals();
});

it('retains filtering and details when opening Models and returning to the Canvas', async () => {
  render();
  await act(() => fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Orders' } }));
  await act(() => fireEvent.click(screen.getByRole('button', { name: 'Details: Orders' })));
  await act(() => fireEvent.click(screen.getByRole('button', { name: 'Orders' })));
  expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('Orders');
  expect(screen.queryByRole('button', { name: 'Customers' })).toBeNull();
  expect(screen.getByText('raw.orders')).toBeTruthy();
  await act(() =>
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Customers' } })
  );
  await act(() => fireEvent.click(screen.getByRole('button', { name: 'Sources' })));
  await act(() => fireEvent.click(screen.getByRole('button', { name: 'Customers' })));
  await act(() => fireEvent.click(screen.getByRole('button', { name: 'Canvas' })));
  const sources = screen.getByRole('button', { name: 'Sources' });
  expect(sources.getAttribute('aria-expanded')).toBe('false');
  expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('Customers');
  await act(() => fireEvent.click(sources));
  await act(() => fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Orders' } }));
  expect(
    screen.getByRole('button', { name: 'Details: Orders' }).getAttribute('aria-expanded')
  ).toBe('true');
});

it.each([
  ['another-project', 'canvas'],
  ['project', 'another-canvas'],
])('resets filter and detail state for scope %s / %s', async (projectId, canvasId) => {
  render();
  await act(() => fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Orders' } }));
  await act(() => fireEvent.click(screen.getByRole('button', { name: 'Details: Orders' })));
  const obsolete = activePresentation!;
  act(() => {
    obsolete.connections.update(() => ({
      open: true,
      selectedId: 'old-connection',
      expandedIds: new Set(['old-connection']),
    }));
  });
  expect(activePresentation?.connections.value.open).toBe(true);
  render(projectId, canvasId);
  act(() => {
    obsolete.onQuery('obsolete');
    obsolete.onSourceQuery('stale');
    obsolete.onOpenChange(false);
    obsolete.onSourcesOpenChange(false);
    obsolete.onToggleDetails('orders');
    obsolete.connections.update((value) => ({ ...value, open: true }));
  });
  expect(activePresentation?.sourceQuery).toBe('');
  expect(activePresentation?.connections.value).toEqual({
    open: null,
    selectedId: null,
    expandedIds: new Set(),
  });
  expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
  expect(screen.getByRole('button', { name: 'Sources' }).getAttribute('aria-expanded')).toBe(
    'true'
  );
  expect(
    screen.getByRole('button', { name: 'Details: Orders' }).getAttribute('aria-expanded')
  ).toBe('false');
});
