// @vitest-environment jsdom
/** Follow worksheet links through a protected Flow change with no fallback to another model. */
import { act, StrictMode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, it, vi, type Mock } from 'vitest';
import type { CanvasShellCanvasCommands } from './canvasShell.types';
import type { CanonicalNode } from '../../types/canonical';
import { CanvasRunModelRouteEntry } from './CanvasRunModelRouteEntry';

const session = vi.hoisted(() => {
  const scope = { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' };
  return { subscribeWorkspaceScope: () => () => {}, getWorkspaceScopeSnapshot: () => scope };
});
vi.mock('../../services/AppServicesContext', () => ({ useSessionContext: () => session }));
let root: Root | undefined;
let container: HTMLDivElement;
afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.unstubAllGlobals();
});

const path =
  '/canvas?fromWorksheet=1&model=orders&canvasId=b&tenant=tenant&project=project&environment=dev';
const target: CanonicalNode = {
  id: 'orders',
  name: 'Orders',
  role: 'transform',
  pluginId: 'dvt',
  kind: 'dvt:transform',
  status: 'idle',
  tags: [],
};
type Select = NonNullable<CanvasShellCanvasCommands['onSelectCanvas']>;
async function follow(
  url = path,
  selected = 'a',
  bootstrapping = false,
  access: Readonly<{ canSelectCanvas?: boolean; documentMembers?: readonly string[] }> = {},
  onRelease?: () => Promise<null>
): Promise<{
  router: ReturnType<typeof createMemoryRouter>;
  inspect: Mock<() => Promise<boolean>>;
  selectCanvas: Mock<Select>;
  openModel: Mock;
  accept: () => Promise<void>;
  ready: () => Promise<void>;
  leave: (id?: string) => Promise<void>;
}> {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  const selectCanvas = vi.fn<Select>();
  const openModel = vi.fn();
  const inspect = vi.fn(async () => true);
  let finishLoading: () => void;
  let switchCanvas: (id: string) => void;
  function Entry(): JSX.Element {
    const [canvasId, setCanvasId] = useState(selected);
    const [loading, setLoading] = useState(bootstrapping);
    finishLoading = () => setLoading(false);
    switchCanvas = setCanvasId;
    const active = canvasId === 'b';
    return (
      <CanvasRunModelRouteEntry
        canvasId={canvasId}
        state="ready"
        nodes={active ? [target] : []}
        modelIds={new Set(active ? [target.id] : [])}
        saving={loading}
        openModel={openModel}
        inspect={inspect}
        selectCanvas={selectCanvas}
        canSelectCanvas
        documents={[{ id: 'a' }, { id: 'b' }]}
        {...access}
      />
    );
  }
  const router = createMemoryRouter(
    [
      {
        path: '/canvas',
        Component: Entry,
        ...(onRelease ? { loader: onRelease } : {}),
      },
    ],
    {
      initialEntries: [url],
      hydrationData: { loaderData: { 0: null } },
    }
  );
  const render = async (): Promise<void> => {
    await act(async () =>
      root!.render(
        <StrictMode>
          <RouterProvider router={router} />
        </StrictMode>
      )
    );
  };
  await render();
  const accept = async (): Promise<void> => {
    await act(async () => {
      switchCanvas('b');
      selectCanvas.mock.calls[0]![1]?.();
    });
  };
  const leave = async (id = 'a'): Promise<void> => {
    await act(async () => switchCanvas(id));
  };
  return {
    router,
    selectCanvas,
    openModel,
    inspect,
    accept,
    leave,
    ready: async () => {
      await act(async () => finishLoading());
    },
  };
}

it('keeps the explicit URL and waits for the matching document before opening once', async () => {
  const journey = await follow();
  expect(journey.selectCanvas).toHaveBeenCalledOnce();
  const [canvas, , guard] = journey.selectCanvas.mock.calls[0]!;
  expect(canvas).toBe('b');
  expect(
    document.querySelector('[data-slot="worksheet-flow-pending"]')?.closest('[role="dialog"]')
  ).toBeNull();
  expect(guard?.requiredModelId).toBe('orders');
  expect(journey.openModel).not.toHaveBeenCalled();
  await journey.accept();
  expect(journey.openModel).toHaveBeenCalledExactlyOnceWith('orders');
  expect(journey.inspect).not.toHaveBeenCalled();
  expect(journey.router.state.location.search).toBe(path.slice(7));
  expect(journey.selectCanvas).toHaveBeenCalledOnce();
});

it('waits for the saved baseline even when the Flow catalogue is already visible', async () => {
  const journey = await follow(path, 'a', true);
  expect(journey.selectCanvas).not.toHaveBeenCalled();
  await journey.ready();
  expect(journey.selectCanvas).toHaveBeenCalledOnce();
});

it('does not save a new revision for an already active destination', async () => {
  const journey = await follow(path, 'b');
  expect(journey.selectCanvas).not.toHaveBeenCalled();
  expect(journey.openModel).toHaveBeenCalledExactlyOnceWith('orders');
});

it('consumes a previous URL when the user explicitly changes Flow after admission', async () => {
  const journey = await follow(path, 'b');
  expect(journey.openModel).toHaveBeenCalledOnce();
  await journey.leave();
  expect(journey.router.state.location.search).toBe('');
  expect(journey.selectCanvas).not.toHaveBeenCalled();
  expect(journey.openModel).toHaveBeenCalledOnce();
});

it('keeps one replacement in flight when the workbench changes during route admission', async () => {
  let complete!: (value: null) => void;
  const waiting = new Promise<null>((resolve) => {
    complete = resolve;
  });
  const journey = await follow(path, 'b', false, {}, () => waiting);
  // Let the first loader stay in flight. Record duplicate dispatches without restarting the router.
  const replace = journey.router.navigate.bind(journey.router);
  const dispatch = vi
    .spyOn(journey.router, 'navigate')
    .mockResolvedValue(undefined)
    .mockImplementationOnce(replace);
  await journey.leave();
  expect(journey.router.state.navigation.state).toBe('loading');
  await journey.leave('c');
  await act(async () => complete(null));
  expect(dispatch).toHaveBeenCalledOnce();
  expect(journey.router.state.location.search).toBe('');
  expect(journey.openModel).toHaveBeenCalledOnce();
  expect(journey.selectCanvas).not.toHaveBeenCalled();
});

it('does not open a definition registered in the project but missing from the requested Flow', async () => {
  const journey = await follow(path, 'b', false, { documentMembers: [] });
  expect(journey.openModel).not.toHaveBeenCalled();
  expect(journey.selectCanvas).not.toHaveBeenCalled();
  expect(document.querySelector('[data-slot="worksheet-flow-unavailable"]')).not.toBeNull();
});

it('does not issue a switch through a read-only session', async () => {
  const journey = await follow(path, 'a', false, { canSelectCanvas: false });
  expect(journey.openModel).not.toHaveBeenCalled();
  expect(journey.selectCanvas).not.toHaveBeenCalled();
  expect(document.querySelector('[data-slot="worksheet-flow-unavailable"]')).not.toBeNull();
});

it('allows a Flow-only link to reveal the graph without opening a different model', async () => {
  const journey = await follow(path.replace('model=orders', 'open=flow'));
  await journey.accept();
  expect(journey.selectCanvas).toHaveBeenCalledOnce();
  expect(journey.openModel).not.toHaveBeenCalled();
  expect(document.querySelector('[data-slot="worksheet-flow-unavailable"]')).toBeNull();
});

it('reports failure and retries the same target only on request', async () => {
  const journey = await follow();
  const guard = journey.selectCanvas.mock.calls[0]![2]!;
  await act(async () => guard.onRejected());
  expect(journey.router.state.location.search).toBe(path.slice(7));
  expect(journey.openModel).not.toHaveBeenCalled();
  const button = document.querySelector<HTMLButtonElement>('[data-slot="worksheet-flow-retry"]');
  expect(button).not.toBeNull();
  await act(async () => button!.click());
  expect(journey.selectCanvas).toHaveBeenCalledTimes(2);
  expect(guard.stillCurrent()).toBe(false);
});

it.each(['project=other', 'canvasId=a', 'authority=dbt-project-files', 'model=other'])(
  'rejects a foreign or ambiguous identity (%s) before any command',
  async (extra) => {
    const journey = await follow(path + '&' + extra);
    expect(journey.selectCanvas).not.toHaveBeenCalled();
    expect(journey.openModel).not.toHaveBeenCalled();
    expect(journey.inspect).not.toHaveBeenCalled();
    expect(document.querySelector('[data-slot="worksheet-flow-unavailable"]')).not.toBeNull();
  }
);

it('ignores a delayed continuation for a superseded link', async () => {
  const journey = await follow();
  const guard = journey.selectCanvas.mock.calls[0]![2]!;
  await act(async () => {
    await journey.router.navigate('/canvas');
  });
  expect(guard.stillCurrent()).toBe(false);
  await journey.accept();
  expect(journey.openModel).not.toHaveBeenCalled();
});
