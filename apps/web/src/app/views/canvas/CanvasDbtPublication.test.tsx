// @vitest-environment jsdom
/** Exercise the explicit model publication boundary and feedback from its protected command. */
import { canvasPostgresPlanSubject } from '@dvt/contracts';
import { act } from 'react';
import { screen, fireEvent, within } from '@testing-library/dom';
import { afterEach, expect, it, vi } from 'vitest';
import { createAppServicesTestOverrides } from '../../../testing/appServicesTestDoubles';
import { createMockSessionContextPort } from '../../../testing/runsPortDoubles';
import { waitForReactQuery, withTestQueryClient } from '../../../testing/reactQueryHarness';
import { AppServicesProvider } from '../../services/AppServicesContext';
import { GraphDbtPublicationError } from '../../ports/graphDbtWorkspaceArtifactPublication';
import { DEFAULT_USER_PERMISSIONS, useAuthorizationStore } from '../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { response } from './CanvasModelSqlOutput.test-support';
import { CanvasDbtPublication } from './CanvasDbtPublication';

let mounted: Awaited<ReturnType<typeof withTestQueryClient>> | undefined;
afterEach(async () => {
  await mounted?.cleanup();
  mounted = undefined;
  useAuthorizationStore.setState(useAuthorizationStore.getInitialState());
  useApplicationLanguageStore.setState(useApplicationLanguageStore.getInitialState());
});

async function mount(
  write = true,
  partial = false
): Promise<{
  publish: ReturnType<typeof vi.fn>;
  scope: ReturnType<ReturnType<typeof createMockSessionContextPort>['getWorkspaceScopeSnapshot']>;
}> {
  useAuthorizationStore
    .getState()
    .setUserPermissions(
      { ...DEFAULT_USER_PERMISSIONS, canBrowseFiles: true, canSaveFiles: write },
      'test'
    );
  useApplicationLanguageStore.setState({ language: 'es' });
  const publish = vi
    .fn()
    .mockResolvedValue({ kind: 'applied', writes: [{ path: 'models/ventas/ventas.sql' }] });
  const sessionContext = createMockSessionContextPort();
  const result = {
    ...response,
    ...(partial ? { relationId: 'join-1' } : {}),
    presentation: { status: 'rewritten' as const, sql: 'SELECT 1', steps: [] },
  };
  const overrides = {
    ...createAppServicesTestOverrides(),
    sessionContext,
    graphDbtWorkspaceArtifactPublicationCommand: { publish },
  };
  mounted = await withTestQueryClient(
    <AppServicesProvider overrides={overrides}>
      <CanvasDbtPublication result={result} modelName="Ventas" />
    </AppServicesProvider>
  );
  return { publish, scope: sessionContext.getWorkspaceScopeSnapshot() };
}

async function confirm(): Promise<void> {
  await act(async () => screen.getByRole('button', { name: 'Publicar en dbt' }).click());
  await act(async () =>
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Publicar' }).click()
  );
}

it('previews real destinations and sends only the reviewed executable identity on confirmation', async () => {
  const { publish, scope } = await mount();
  await act(async () => screen.getByRole('button', { name: 'Publicar en dbt' }).click());
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('models/ventas/ventas.sql')).toBeTruthy();
  expect(dialog.getByText('models/ventas/schema.yml')).toBeTruthy();
  expect(dialog.getByText('dbt_project.yml')).toBeTruthy();
  expect(publish).not.toHaveBeenCalled();
  const input = dialog.getByLabelText('Nombre del modelo dbt');
  await act(async () => {
    fireEvent.change(input, { target: { value: '../unsafe' } });
  });
  expect(dialog.getByRole('button', { name: 'Publicar' })).toHaveProperty('disabled', true);
  await act(async () => {
    fireEvent.change(input, { target: { value: 'totales' } });
  });
  await act(async () => dialog.getByRole('button', { name: 'Publicar' }).click());
  await waitForReactQuery(
    () =>
      publish.mock.calls.length === 1 &&
      document.body.textContent?.includes('Archivos guardados') === true
  );
  expect(publish).toHaveBeenCalledExactlyOnceWith({
    nativeModel: { ...canvasPostgresPlanSubject(response), name: 'totales' },
    scope,
  });
});
it('keeps graph and manual files intact on conflict and identifies the protected path', async () => {
  const { publish } = await mount();
  publish.mockResolvedValue({ kind: 'conflict', conflicts: [{ path: 'models/other/ventas.sql' }] });
  await confirm();
  await waitForReactQuery(() => screen.queryByRole('alert') != null);
  expect(screen.getByRole('alert').textContent).toContain('models/other/ventas.sql');
  expect(publish).toHaveBeenCalledTimes(1);
});
it('requests a fresh SQL inspection after a revision conflict', async () => {
  const { publish } = await mount();
  publish.mockRejectedValue(new GraphDbtPublicationError('stale'));
  await confirm();
  await waitForReactQuery(() => screen.queryByRole('alert') != null);
  expect(screen.getByRole('alert').textContent).toContain('Vuelve a generar');
  expect(publish).toHaveBeenCalledTimes(1);
});
it.each([
  [false, false],
  [true, true],
])('hides publication when write=%s partial=%s', async (write, partial) => {
  await mount(write, partial);
  expect(screen.queryByRole('button')).toBeNull();
});
