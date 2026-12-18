// @vitest-environment jsdom
import { fireEvent, getByRole, queryByRole } from '@testing-library/dom';
import { act } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, it, vi } from 'vitest';
import {
  createAppServicesTestOverrides,
  createMockWorkspaceScopeSelectionPort,
} from '../../../testing/appServicesTestDoubles';
import { waitForReactQuery, withTestQueryClient } from '../../../testing/reactQueryHarness';
import { resolveShellTopBarCopy } from '../../components/shell/copy';
import { ShellWorkspaceScopeSelector } from '../../components/shell/ShellWorkspaceScopeSelector';
import { WorkspaceScopeGuardProvider } from '../../components/shell/WorkspaceScopeGuard';
import type {
  WorkspaceScopeIdentity,
  WorkspaceScopeSelectionPort,
} from '../../ports/workspaceScopeSelection';
import { AppServicesProvider } from '../../services/AppServicesContext';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import EntitiesView from './EntitiesView';
import { entityCopy } from './entityCopy';

type MountedEditor = Awaited<ReturnType<typeof withTestQueryClient>> & {
  selectWorkspaceScope: WorkspaceScopeSelectionPort['selectWorkspaceScope'];
  other: WorkspaceScopeIdentity;
  router: ReturnType<typeof createMemoryRouter>;
};

async function mountEntities(): Promise<MountedEditor> {
  const port = createMockWorkspaceScopeSelectionPort();
  const active = port.getSelection().selectedScope;
  const other = { ...active, projectId: 'other' };
  const selection = { ...port.getSelection(), availableScopes: [active, other] };
  const selectWorkspaceScope = vi.fn(port.selectWorkspaceScope);
  const router = createMemoryRouter([{ path: '/', element: <EntitiesView /> }]);
  const mounted = await withTestQueryClient(
    <AppServicesProvider
      overrides={{
        ...createAppServicesTestOverrides(),
        workspaceScopeSelection: { ...port, getSelection: () => selection, selectWorkspaceScope },
        entities: {
          get: async () => ({ canWrite: true, entities: [], sources: [] }),
          accept: vi.fn(),
        },
      }}
    >
      <WorkspaceScopeGuardProvider>
        <ShellWorkspaceScopeSelector
          copy={resolveShellTopBarCopy('en')}
          projectLabel={active.projectId}
        />
        <RouterProvider router={router} />
      </WorkspaceScopeGuardProvider>
    </AppServicesProvider>
  );
  return { ...mounted, selectWorkspaceScope, other, router };
}

async function editDraft(container: HTMLElement): Promise<HTMLInputElement> {
  const copy = entityCopy[useApplicationLanguageStore.getState().language];
  const create = (): HTMLElement | null => queryByRole(container, 'button', { name: copy.create });
  await waitForReactQuery(() => create() !== null);
  await act(async () => fireEvent.click(create()!));
  const input = getByRole<HTMLInputElement>(container, 'textbox', { name: copy.name });
  await act(async () => fireEvent.change(input, { target: { value: 'Orders' } }));
  return input;
}

async function chooseWorkspace(container: HTMLElement): Promise<HTMLElement> {
  const trigger = getByRole(container, 'button', { name: /Change workspace/ });
  await act(async () => fireEvent.click(trigger));
  const dialog = getByRole(document.body, 'dialog', { name: 'Workspace context' });
  const project = getByRole(dialog, 'combobox', { name: 'Project' });
  await act(async () => fireEvent.change(project, { target: { value: 'other' } }));
  return getByRole(dialog, 'button', { name: /Open other/ });
}

it('keeps unsaved entity edits until the user confirms a workspace change outside the router', async () => {
  const mounted = await mountEntities();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  try {
    const input = await editDraft(mounted.container);
    const open = await chooseWorkspace(mounted.container);
    await act(async () => fireEvent.click(open));
    expect(mounted.selectWorkspaceScope).not.toHaveBeenCalled();
    expect(input.isConnected).toBe(true);
    expect(input.value).toBe('Orders');
    expect(queryByRole(document.body, 'alert')).toBeNull();
    await act(async () => fireEvent.click(open));
    expect(mounted.selectWorkspaceScope).toHaveBeenCalledExactlyOnceWith(mounted.other);
    expect(confirm).toHaveBeenCalledTimes(2);
  } finally {
    confirm.mockRestore();
    await mounted.cleanup();
    mounted.router.dispose();
  }
});
