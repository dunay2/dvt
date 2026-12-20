// @vitest-environment jsdom
/** Prove retained Run destinations admit once and preserve rejection under effect replay. */
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, it, vi, type Mock } from 'vitest';
import type { CanonicalNode } from '../../types/canonical';
import { CanvasRunModelRouteEntry } from './CanvasRunModelRouteEntry';

const session = vi.hoisted(() => {
  const scope = { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' };
  return { subscribeWorkspaceScope: () => () => {}, getWorkspaceScopeSnapshot: () => scope };
});
vi.mock('../../services/AppServicesContext', () => ({ useSessionContext: () => session }));
vi.mock('../../stores/authorizationStore', () => ({
  useAuthorizationStore: (
    select: (state: { userPermissions: { canViewRun: boolean } }) => boolean
  ) => select({ userPermissions: { canViewRun: true } }),
}));
vi.mock('../runs/RunModelReturn', () => ({
  RunModelReturn: () => <span>Return to run</span>,
}));
let root: Root | undefined;
let container: HTMLDivElement;
afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.unstubAllGlobals();
});

async function open({
  project = 'project',
  inspect = vi.fn(async () => true),
  query = new URLSearchParams(),
  draft = false,
  inspectedNodeId = undefined as string | undefined,
} = {}): Promise<{
  router: ReturnType<typeof createMemoryRouter>;
  inspect: Mock<() => Promise<boolean>>;
  openModel: Mock;
}> {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  const node: CanonicalNode = {
    id: 'model.orders',
    name: 'Orders',
    pluginId: 'dbt',
    kind: 'dbt:model',
    role: 'transform',
    status: 'idle',
    tags: [],
    metadata: draft ? {} : { authority: 'dbt-project-files', resourceType: 'model' },
  };
  const openModel = vi.fn();
  const destination = new URLSearchParams({
    canvasId: 'analytics',
    fromRun: 'run-A',
    model: 'model.orders',
    tenant: 'tenant',
    project,
    environment: 'dev',
  });
  if (!draft) {
    destination.set('authority', 'dbt-project-files');
    destination.set('projectRoot', 'dbt');
  }
  query.forEach((value, name) => destination.set(name, value));
  const router = createMemoryRouter(
    [
      {
        path: '/canvas',
        element: (
          <CanvasRunModelRouteEntry
            inspectedNodeId={inspectedNodeId}
            canvasId="analytics"
            state={draft ? 'empty' : 'ready'}
            nodes={[node]}
            modelIds={new Set(draft ? [node.id] : [])}
            openModel={openModel}
            inspect={inspect}
          />
        ),
      },
      { path: '/runs/:runId', element: <p>Retained run</p> },
    ],
    {
      initialEntries: ['/canvas?' + destination.toString()],
    }
  );
  await act(async () =>
    root!.render(
      <StrictMode>
        <RouterProvider router={router} />
      </StrictMode>
    )
  );
  return { router, inspect, openModel };
}

it('opens a retained draft model before its cards have been painted', async () => {
  const mounted = await open({ draft: true });
  expect(mounted.openModel).toHaveBeenCalledExactlyOnceWith('model.orders');
  expect(mounted.inspect).not.toHaveBeenCalled();
  expect(mounted.router.state.location.pathname).toBe('/canvas');
});

it('rejects a missing draft model even with an empty viewport', async () => {
  const mounted = await open({ draft: true, query: new URLSearchParams({ model: 'missing' }) });
  expect(mounted.openModel).not.toHaveBeenCalled();
  expect(mounted.inspect).not.toHaveBeenCalled();
  expect(mounted.router.state.location.search).toBe('?tab=models&unavailable=1&model=missing');
});

it('returns to the same Run when the existing inspector rejects a StrictMode entry', async () => {
  const mounted = await open({ inspect: vi.fn(async () => false) });
  expect(mounted.inspect).toHaveBeenCalledExactlyOnceWith('model.orders', 'code');
  expect(mounted.router.state.location).toMatchObject({
    pathname: '/runs/run-A',
    search: '?tab=models&unavailable=1&model=model.orders',
  });
});

it('admits the exact model once and never substitutes the active model', async () => {
  const mounted = await open();
  expect(mounted.inspect).toHaveBeenCalledExactlyOnceWith('model.orders', 'code');
  expect(mounted.openModel).not.toHaveBeenCalled();
});

it.each([
  ['model.orders', true],
  ['model.another', false],
])('uses the inspected file model %s to show its Run origin', async (inspectedNodeId, visible) => {
  await open({ inspectedNodeId });
  expect(container.textContent?.includes('Return to run')).toBe(visible);
});

it('rejects a cross-project destination before any model command', async () => {
  const mounted = await open({ project: 'other' });
  expect(mounted.inspect).not.toHaveBeenCalled();
  expect(mounted.openModel).not.toHaveBeenCalled();
  expect(mounted.router.state.location.pathname).toBe('/runs/run-A');
});

it.each([
  { parameter: 'tenant', value: 'other' },
  { parameter: 'environment', value: 'other' },
  { parameter: 'canvasId', value: 'other' },
  { parameter: 'model', value: 'missing' },
  { parameter: 'authority', value: 'graph-draft' },
])('rejects a mismatched retained destination %j before commands', async ({ parameter, value }) => {
  const mounted = await open({ query: new URLSearchParams({ [parameter]: value }) });
  expect(mounted.inspect).not.toHaveBeenCalled();
  expect(mounted.openModel).not.toHaveBeenCalled();
  expect(mounted.router.state.location).toMatchObject({
    pathname: '/runs/run-A',
    search: '?tab=models&unavailable=1&model=' + (parameter === 'model' ? value : 'model.orders'),
  });
});
