// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/dom';
import { act } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServicesTestOverrides } from '../../../testing/appServicesTestDoubles';
import { withTestQueryClient } from '../../../testing/reactQueryHarness';
import { createMockWarehouseSourceImportPort } from '../../../testing/workspacePortDoubles';
import { AppServicesProvider } from '../../services/AppServicesContext';
import { ApiError } from '../../services/api/createApiClient';
import { ProjectConnections } from './ProjectConnections';
import { resolveProjectManagementCopy } from './projectManagementCopy';

const denied = new ApiError({
  message: 'Forbidden',
  endpoint: '/workspace/warehouse/connections',
  statusCode: 403,
  category: 'forbidden',
});
const copy = resolveProjectManagementCopy('en');

describe('Project connection management', () => {
  let mounted: Awaited<ReturnType<typeof withTestQueryClient>> | undefined;
  afterEach(async () => mounted?.cleanup());

  async function mount(
    port: ReturnType<typeof createMockWarehouseSourceImportPort>
  ): Promise<void> {
    const overrides = createAppServicesTestOverrides();
    const scope = overrides.sessionContext!.getWorkspaceScope();
    mounted = await withTestQueryClient(
      <AppServicesProvider overrides={{ ...overrides, warehouseSourceImport: port }}>
        <MemoryRouter>
          <ProjectConnections copy={copy} expand scope={scope} />
        </MemoryRouter>
      </AppServicesProvider>
    );
  }

  it('reports denied catalog access without offering changes', async () => {
    await mount({
      ...createMockWarehouseSourceImportPort(),
      listWarehouseConnections: vi.fn().mockRejectedValue(denied),
    });
    expect((await screen.findByRole('alert')).textContent).toBe(copy.connectionAccessDenied);
    expect(screen.queryByRole('button', { name: 'New connection' })).toBeNull();
  });

  it('opens the scoped connection controls without a Canvas and reports a rejected test', async () => {
    const connection = {
      id: 'pg-one',
      name: 'Team warehouse',
      database: 'sales',
      type: 'postgres' as const,
    };
    const port = {
      ...createMockWarehouseSourceImportPort(),
      importSources: vi.fn(),
      listWarehouseConnections: vi.fn().mockResolvedValue([connection]),
      testWarehouseConnection: vi.fn().mockRejectedValue(denied),
    };
    await mount(port);
    const option = await screen.findByRole('button', { name: /Team warehouse/ });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(port.listWarehouseConnections).toHaveBeenCalledTimes(1);
    await act(async () => option.click());
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Test connection' })));
    expect(port.testWarehouseConnection).toHaveBeenCalledWith('pg-one');
    expect(
      await screen.findByText('You do not have permission to perform this action.')
    ).toBeTruthy();
    expect(port.importSources).not.toHaveBeenCalled();
  });
});
