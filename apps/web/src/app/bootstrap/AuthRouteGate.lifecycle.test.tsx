// @vitest-environment jsdom
/** Owned concern: prove route cleanup protects real session projections, not only component state. */
import { fireEvent } from '@testing-library/dom';
import { act, StrictMode, useLayoutEffect } from 'react';
import {
  Link,
  MemoryRouter,
  Outlet,
  Route,
  Routes,
  useLocation,
  createMemoryRouter,
  RouterProvider,
} from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withTestQueryClient } from '../../testing/reactQueryHarness';
import { DEFAULT_USER_PERMISSIONS, useAuthorizationStore } from '../stores/authorizationStore';
import { useSessionStore } from '../stores/sessionStore';
import {
  controlledSessionClient,
  workspaceResponse,
} from '../services/session/protectedRouteSessionContext.testSupport';
import AuthRouteGate, {
  AuthRouteSurface,
  protectedNavigation,
  RoutedAuthGate,
  SessionChecking,
} from './AuthRouteGate';

const api = vi.hoisted(() => ({ getJson: vi.fn() }));
vi.mock('../services/api/createApiClient', async (loadOriginal) => ({
  ...(await loadOriginal<typeof import('../services/api/createApiClient')>()),
  createApiClient: () => api,
}));

function ProtectedWorkspaceProbe({
  onCommit,
}: Readonly<{ onCommit?: (route: string) => void }>): JSX.Element {
  const location = useLocation();
  const route = `${location.pathname}${location.search}${location.hash}`;
  useLayoutEffect(() => {
    onCommit?.(route);
  }, [onCommit, route]);
  return <p>Protected workspace</p>;
}

function RoutesUnderTest({
  initial = '/canvas',
  target = '/canvas?next',
  onProtectedCommit,
}: Readonly<{
  initial?: string;
  target?: string;
  onProtectedCommit?: (route: string) => void;
}> = {}): JSX.Element {
  return (
    <MemoryRouter initialEntries={[initial]}>
      <Link to="/login">Public route</Link>
      <Link to={target}>Next protected route</Link>
      <Routes>
        <Route path="/login" element={<p>Login recovery</p>} />
        <Route
          element={
            <AuthRouteGate>
              <section data-testid="admitted-shell">
                <nav aria-label="Persistent navigation">Workspace navigation</nav>
                <AuthRouteSurface>
                  <Outlet />
                </AuthRouteSurface>
              </section>
            </AuthRouteGate>
          }
        >
          <Route
            path="/canvas"
            element={<ProtectedWorkspaceProbe onCommit={onProtectedCommit} />}
          />
          <Route path="/runs" element={<ProtectedWorkspaceProbe onCommit={onProtectedCommit} />} />
          <Route
            path="/runs/:runId"
            element={<ProtectedWorkspaceProbe onCommit={onProtectedCommit} />}
          />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

function createProbeRouter(
  commits: string[],
  prepare: (url: URL) => Promise<void> | undefined
): ReturnType<typeof createMemoryRouter> {
  return createMemoryRouter(
    [
      { path: '/login', element: <p>Login recovery</p> },
      {
        path: '/',
        ...protectedNavigation(prepare),
        hydrateFallbackElement: <SessionChecking />,
        element: (
          <RoutedAuthGate>
            <section data-testid="admitted-shell">
              <nav>Workspace navigation</nav>
              <AuthRouteSurface>
                <Outlet />
              </AuthRouteSurface>
            </section>
          </RoutedAuthGate>
        ),
        children: ['/canvas', '/runs', '/sql'].map((path) => ({
          path,
          element: <ProtectedWorkspaceProbe onCommit={(route) => commits.push(route)} />,
        })),
      },
    ],
    { initialEntries: ['/canvas'] }
  );
}

describe('AuthRouteGate publication lifetime', () => {
  const originalSession = useSessionStore.getState();
  const originalAuthorization = useAuthorizationStore.getState();
  let mounted: Awaited<ReturnType<typeof withTestQueryClient>> | undefined;
  let transport: ReturnType<typeof controlledSessionClient>;
  let router: ReturnType<typeof createProbeRouter> | undefined;

  beforeEach(() => {
    transport = controlledSessionClient();
    api.getJson.mockImplementation(transport.client.getJson);
    useSessionStore.setState({ ...originalSession, projectId: 'initial' });
    useAuthorizationStore.setState({ userPermissions: DEFAULT_USER_PERMISSIONS });
  });
  afterEach(async () => {
    await mounted?.cleanup();
    mounted = undefined;
    router?.dispose();
    router = undefined;
    useSessionStore.setState(originalSession, true);
    useAuthorizationStore.setState(originalAuthorization, true);
    vi.clearAllMocks();
  });

  it('discards a late workspace response after navigation to the public route', async () => {
    mounted = await withTestQueryClient(<RoutesUnderTest />);
    await act(async () => {
      transport.requests[0]!.resolve({ permissions: { canRun: true } });
    });
    expect(transport.requests[1]!.endpoint).toBe('/workspace/context');
    await act(async () => {
      fireEvent.click(mounted!.container.querySelector('a')!);
    });
    expect(mounted.container.textContent).toContain('Login recovery');
    await act(async () => {
      transport.requests[1]!.resolve(workspaceResponse('obsolete'));
    });
    expect(useSessionStore.getState().projectId).toBe('initial');
    expect(useAuthorizationStore.getState().userPermissions.canRun).toBe(false);
    expect(mounted.container.textContent).not.toContain('Protected workspace');
    expect(transport.requests[1]!.init?.signal?.aborted).toBe(true);
  });

  it('does not start a workspace request when unmounted during the session request', async () => {
    mounted = await withTestQueryClient(<RoutesUnderTest />);
    await mounted.cleanup();
    await act(async () => {
      transport.requests[0]!.resolve({});
    });
    expect(transport.requests).toHaveLength(1);
    expect(useSessionStore.getState().projectId).toBe('initial');
  });

  it('does not admit an old success after a newer protected navigation is denied', async () => {
    mounted = await withTestQueryClient(<RoutesUnderTest />);
    await act(async () => {
      transport.requests[0]!.resolve({ permissions: { canRun: true } });
    });
    await act(async () => {
      fireEvent.click(mounted!.container.querySelectorAll('a')[1]!);
    });
    expect(transport.requests[2]!.endpoint).toBe('/session');
    await act(async () => {
      transport.requests[2]!.reject({ statusCode: 401, endpoint: '/session' });
    });
    expect(mounted.container.textContent).toContain('Login recovery');
    await act(async () => {
      transport.requests[1]!.resolve(workspaceResponse('obsolete'));
    });
    expect(useSessionStore.getState().projectId).toBe('initial');
    expect(useAuthorizationStore.getState().userPermissions.canRun).toBe(false);
    expect(mounted.container.textContent).not.toContain('Protected workspace');
  });

  it('allows the current StrictMode setup but not the cleaned-up setup', async () => {
    mounted = await withTestQueryClient(
      <StrictMode>
        <RoutesUnderTest />
      </StrictMode>
    );
    expect(transport.requests).toHaveLength(2);
    await act(async () => {
      transport.requests[1]!.resolve({ permissions: { canRun: false } });
    });
    await act(async () => {
      transport.requests[2]!.resolve(workspaceResponse('current'));
    });
    expect(mounted.container.textContent).toContain('Protected workspace');
    await act(async () => {
      transport.requests[0]!.resolve({ permissions: { canRun: true } });
    });
    expect(transport.requests).toHaveLength(3);
    expect(useSessionStore.getState().projectId).toBe('current');
    expect(useAuthorizationStore.getState().userPermissions.canRun).toBe(false);
  });

  for (const target of ['/runs', '/canvas?next', '/canvas#next']) {
    it.each(['allowed', 'denied', 'onboarding'] as const)(
      `keeps the requested ${target} from committing before its %s admission completes`,
      async (outcome) => {
        const committedRoutes: string[] = [];
        router = createProbeRouter(committedRoutes, () => undefined);
        mounted = await withTestQueryClient(<RouterProvider router={router} />);
        expect(mounted.container.querySelector('[data-testid="admitted-shell"]')).toBeNull();
        await act(async () => {
          transport.requests[0]!.resolve({});
        });
        await act(async () => {
          transport.requests[1]!.resolve(workspaceResponse('initial'));
        });
        expect(committedRoutes).toEqual(['/canvas']);
        const shell = mounted.container.querySelector('[data-testid="admitted-shell"]');
        const navigation = mounted.container.querySelector('nav');
        const previous = mounted.container.querySelector('p')!;
        expect(shell).not.toBeNull();
        await act(async () => {
          void router!.navigate(target);
        });
        expect(transport.requests[2]!.endpoint).toBe('/session');
        expect(committedRoutes).not.toContain(target);
        // A fragment change skips router loaders and must still fail closed.
        expect(previous.isConnected).toBe(!target.includes('#'));
        expect(mounted.container.querySelector('[data-testid="admitted-shell"]')).toBe(shell);
        expect(mounted.container.querySelector('nav')).toBe(navigation);
        await act(async () => {
          transport.requests[2]!.resolve({});
        });
        expect(committedRoutes).not.toContain(target);
        expect(previous.isConnected).toBe(!target.includes('#'));
        await act(async () => {
          if (outcome === 'allowed') transport.requests[3]!.resolve(workspaceResponse('current'));
          else if (outcome === 'onboarding')
            transport.requests[3]!.reject({
              statusCode: 403,
              endpoint: '/workspace/context',
              responseBody: { error: { reason: 'workspace_context_not_granted' } },
            });
          else transport.requests[3]!.reject({ statusCode: 401, endpoint: '/workspace/context' });
        });
        if (outcome === 'allowed') {
          expect(mounted.container.querySelector('[data-testid="admitted-shell"]')).toBe(shell);
          expect(committedRoutes).toEqual(['/canvas', target]);
          expect(useSessionStore.getState().projectId).toBe('current');
        } else {
          expect(mounted.container.querySelector('[data-testid="admitted-shell"]')).toBeNull();
          expect(committedRoutes).toEqual(['/canvas']);
          if (outcome === 'onboarding') {
            expect(
              mounted.container.querySelector('[data-slot="project-onboarding-root"]')
            ).not.toBeNull();
          } else expect(mounted.container.textContent).toContain('Login recovery');
        }
      }
    );
  }

  it('discards an admitted but still importing page when the user changes destination', async () => {
    const commits: string[] = [];
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    router = createProbeRouter(commits, (url) => (url.pathname === '/runs' ? pending : undefined));
    mounted = await withTestQueryClient(<RouterProvider router={router} />);
    const { requests } = transport;
    await act(async () => {
      requests[0]!.resolve({});
    });
    await act(async () => {
      requests[1]!.resolve(workspaceResponse('initial'));
    });
    const source = mounted.container.querySelector('p')!;
    await act(async () => {
      void router!.navigate('/runs');
    });
    await act(async () => {
      requests[2]!.resolve({ permissions: { canRun: true } });
    });
    await act(async () => {
      requests[3]!.resolve(workspaceResponse('discarded'));
    });
    expect(source.isConnected).toBe(true);
    expect(useSessionStore.getState().projectId).toBe('initial');
    await act(async () => {
      void router!.navigate('/sql');
    });
    expect(requests[3]!.init?.signal?.aborted).toBe(true);
    await act(async () => {
      requests[4]!.resolve({ permissions: { canRun: false } });
    });
    await act(async () => {
      requests[5]!.resolve(workspaceResponse('latest'));
    });
    await act(async () => {
      release();
    });
    expect(commits).toEqual(['/canvas', '/sql']);
    expect(useSessionStore.getState().projectId).toBe('latest');
    expect(useAuthorizationStore.getState().userPermissions.canRun).toBe(false);
  });

  it.each([
    ['/runs/a?tab=provenance', true],
    ['/runs/a', true],
    ['/runs/a?tab=diagnostics', true],
    ['/runs/b?tab=result', false],
    ['/runs/a?tab=provenance&project=other', false],
    ['/runs/a?tab=models', false],
  ] as const)(
    'preserves the mounted surface only for local run sections (%s)',
    async (target, local) => {
      mounted = await withTestQueryClient(
        <RoutesUnderTest initial="/runs/a?tab=result" target={target} />
      );
      await act(async () => {
        transport.requests[0]!.resolve({});
      });
      await act(async () => {
        transport.requests[1]!.resolve(workspaceResponse('current'));
      });
      const surface = mounted.container.querySelector('p')!;
      expect(surface.textContent).toBe('Protected workspace');
      await act(async () => {
        fireEvent.click(mounted!.container.querySelectorAll('a')[1]!);
      });
      expect(surface.isConnected).toBe(local);
      expect(transport.requests).toHaveLength(local ? 2 : 3);
    }
  );

  it('retains current admission for an identical requested route', async () => {
    mounted = await withTestQueryClient(<RoutesUnderTest target="/canvas" />);
    await act(async () => {
      transport.requests[0]!.resolve({});
    });
    await act(async () => {
      transport.requests[1]!.resolve(workspaceResponse('current'));
    });
    await act(async () => {
      fireEvent.click(mounted!.container.querySelectorAll('a')[1]!);
    });
    expect(transport.requests).toHaveLength(2);
    expect(mounted.container.textContent).toContain('Protected workspace');
    expect(useSessionStore.getState().projectId).toBe('current');
  });
});
