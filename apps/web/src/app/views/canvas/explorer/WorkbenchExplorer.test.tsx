// @vitest-environment jsdom
/** GH-4277: prove disclosure cannot read hidden, revoked or failed workspace data. */
import { act } from 'react';
import { fireEvent, screen } from '@testing-library/dom';
import { afterEach, expect, it, vi } from 'vitest';
import { createAppServicesTestOverrides } from '../../../../testing/appServicesTestDoubles';
import {
  createMockRunsService,
  createMockSessionContextPort,
} from '../../../../testing/runsPortDoubles';
import { waitForReactQuery, withTestQueryClient } from '../../../../testing/reactQueryHarness';
import { AppServicesProvider } from '../../../services/AppServicesContext';
import {
  useAuthorizationStore,
  DEFAULT_USER_PERMISSIONS,
} from '../../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { resolveCanvasExplorerCopy } from './canvasExplorerCopy';
import { CanvasWarehouseConnections } from './CanvasWarehouseConnections';
import { ExplorerResources } from './ExplorerResources';
import { WorkbenchExplorer } from './WorkbenchExplorer';

const original = useAuthorizationStore.getState();
const language = useApplicationLanguageStore.getState().language;
const copy = resolveCanvasExplorerCopy('es');
let mounted: Awaited<ReturnType<typeof withTestQueryClient>> | undefined;

afterEach(async () => {
  await mounted?.cleanup();
  mounted = undefined;
  useAuthorizationStore.setState(original, true);
  useApplicationLanguageStore.setState({ language });
});

function grantReads(canListRuns: boolean, principal = 'owner'): void {
  useAuthorizationStore
    .getState()
    .setUserPermissions({ ...DEFAULT_USER_PERMISSIONS, canListRuns }, principal);
}

async function press(name: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

it('reads on demand, retries locally in Spanish and removes run data on revocation', async () => {
  const runsService = createMockRunsService(createMockSessionContextPort());
  const list = vi
    .spyOn(runsService, 'listRunSummaries')
    .mockRejectedValueOnce(new Error('private upstream text'))
    .mockResolvedValue([{ runId: 'orders', status: 'completed' }]);
  const overrides = { ...createAppServicesTestOverrides(), runsService };
  const view = (visible: boolean): JSX.Element => (
    <AppServicesProvider overrides={overrides}>
      <WorkbenchExplorer visible={visible} copy={copy}>
        <span>Proyecto</span>
      </WorkbenchExplorer>
    </AppServicesProvider>
  );
  useApplicationLanguageStore.setState({ language: 'es' });
  grantReads(true);
  mounted = await withTestQueryClient(view(true));
  expect(list).not.toHaveBeenCalled();
  await press(copy.runsPanel);
  await waitForReactQuery(() => screen.queryByRole('alert') != null);
  expect(screen.getByRole('alert').textContent).not.toContain('private upstream text');
  await press(copy.retry);
  await waitForReactQuery(() => screen.queryByText('orders') != null);
  expect(list).toHaveBeenCalledTimes(2);
  const input = screen.getByRole('searchbox');
  act(() => {
    fireEvent.change(input, { target: { value: 'order' } });
  });
  await press(copy.connectionsPanel);
  await press(copy.runsPanel);
  await waitForReactQuery(() => screen.queryByRole('searchbox') != null);
  expect(screen.getByRole('searchbox')).toHaveProperty('value', 'order');
  const reads = list.mock.calls.length;
  await mounted.render(view(false));
  expect(screen.queryByText('orders')).toBeNull();
  act(() => {
    grantReads(false);
  });
  await mounted.render(view(true));
  expect(screen.queryByRole('button', { name: copy.runsPanel })).toBeNull();
  expect(screen.queryByText('orders')).toBeNull();
  expect(list).toHaveBeenCalledTimes(reads);
});

it('does not show the previous account run while revalidating the same workspace', async () => {
  const runsService = createMockRunsService(createMockSessionContextPort());
  let finish: () => void = () => {
    throw new Error('Second read not started');
  };
  vi.spyOn(runsService, 'listRunSummaries')
    .mockResolvedValueOnce([{ runId: 'previous-account', status: 'failed' }])
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve([{ runId: 'new-account', status: 'completed' }]);
        })
    );
  grantReads(true);
  mounted = await withTestQueryClient(
    <AppServicesProvider overrides={{ ...createAppServicesTestOverrides(), runsService }}>
      <WorkbenchExplorer visible copy={copy}>
        <span>Proyecto</span>
      </WorkbenchExplorer>
    </AppServicesProvider>
  );
  await press(copy.runsPanel);
  await waitForReactQuery(() => screen.queryByText('previous-account') != null);
  act(() => {
    grantReads(true, 'another-user');
  });
  await press(copy.runsPanel);
  expect(screen.queryByText('previous-account')).toBeNull();
  act(() => {
    finish();
  });
  await waitForReactQuery(() => screen.queryByText('new-account') != null);
});

it('keeps connections exclusive to their panel and retains details without reading hidden panels', async () => {
  const services = createAppServicesTestOverrides();
  const listWarehouseConnections = vi.fn(async () => [
    { id: 'local', name: 'Almacén norte', type: 'postgres' as const, database: 'demo' },
  ]);
  const onManage = vi.fn();
  const overrides = {
    ...services,
    warehouseSourceImport: { ...services.warehouseSourceImport!, listWarehouseConnections },
  };
  useApplicationLanguageStore.setState({ language: 'es' });
  grantReads(true);
  mounted = await withTestQueryClient(
    <AppServicesProvider overrides={overrides}>
      <WorkbenchExplorer visible copy={copy}>
        <CanvasWarehouseConnections onManage={onManage} />
        <ExplorerResources>
          <input aria-label="Recursos" />
        </ExplorerResources>
      </WorkbenchExplorer>
    </AppServicesProvider>
  );

  const resources = screen.getByLabelText('Recursos');
  expect(screen.queryByRole('heading', { name: copy.connections })).toBeNull();
  expect(screen.queryByRole('button', { name: copy.manageConnections })).toBeNull();
  expect(listWarehouseConnections).not.toHaveBeenCalled();

  await press(copy.connectionsPanel);
  await waitForReactQuery(() => screen.queryByText('Almacén norte') != null);
  expect(listWarehouseConnections).toHaveBeenCalledTimes(1);
  const heading = screen.getByRole('heading', { name: copy.connections });
  expect(heading.querySelector('[data-slot="canvas-explorer-connection-count"]')?.textContent).toBe(
    '1'
  );
  expect(screen.queryByRole('textbox')).toBeNull();
  await press('Almacén norte');
  await press('Detalles: Almacén norte');
  await press(copy.manageConnections);
  expect(onManage).toHaveBeenCalledOnce();

  await press(copy.resourcesPanel);
  expect(screen.getByRole('textbox')).toBe(resources);
  expect(screen.queryByText('Almacén norte')).toBeNull();
  await press(copy.connectionsPanel);
  expect(screen.getByRole('button', { name: 'Almacén norte' }).getAttribute('aria-pressed')).toBe(
    'true'
  );
  expect(
    screen.getByRole('button', { name: 'Detalles: Almacén norte' }).getAttribute('aria-expanded')
  ).toBe('true');
});
