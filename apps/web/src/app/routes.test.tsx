// @vitest-environment jsdom
import { fireEvent } from '@testing-library/dom';
import { createAppServicesTestOverrides } from '../testing/appServicesTestDoubles';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockUsePublishedRouteBootstrap = vi.hoisted(() => vi.fn());

vi.mock('./bootstrap/usePublishedRouteBootstrap', () => ({
  usePublishedRouteBootstrap: (...args: unknown[]) => mockUsePublishedRouteBootstrap(...args),
}));

import { WorkspaceScopeSelectionError } from './services/session/workspaceScopeSelectionPort';
import AppProviders from './AppProviders';
import {
  findChildRouteById,
  findChildRouteByPath,
  getRootRoute,
  readLeftNavigationCaptions,
} from './appRoute.test.support';
import { createHydrationCompleteBootstrapCommand } from './bootstrap/appBootstrapCommands';
import { setBootstrapStepStatus, startBootstrapScreen } from './bootstrap/appBootstrapScreen';
import type { CapabilitiesResponse } from './queries/useCapabilitiesQuery';
import { createAppRoutes } from './routes';
import { createTestQueryClient, waitForReactQuery } from '../testing/reactQueryHarness';
import { CANVAS_ROUTE_BOOTSTRAP_HANDLE } from './views/canvas/canvasDraftPresentationStore';

const jsonHeaders = {
  'content-type': 'application/json',
};

const ROUTE_INTEGRATION_TIMEOUT_MS = 15_000;

function mountBootstrapDom(): void {
  document.body.insertAdjacentHTML(
    'beforeend',
    `
      <div id="app-loading-screen" data-state="loading">
        <output id="app-loading-announcement"></output>
        <h1 id="app-loading-title"></h1>
        <p id="app-loading-message"></p>
        <ul id="app-loading-steps">
          <li data-bootstrap-step="hydrate" data-status="pending"><span data-bootstrap-detail></span></li>
          <li data-bootstrap-step="services" data-status="pending"><span data-bootstrap-detail></span></li>
          <li data-bootstrap-step="capabilities" data-status="pending"><span data-bootstrap-detail></span></li>
          <li data-bootstrap-step="health" data-status="pending"><span data-bootstrap-detail></span></li>
          <li data-bootstrap-step="route" data-status="pending"><span data-bootstrap-detail></span></li>
        </ul>
        <div id="app-loading-progress">
          <progress max="100" value="0"></progress>
          <span data-app-loading-progress-percent></span>
        </div>
        <span id="app-loading-version"></span>
        <span id="app-loading-build-date"></span>
      </div>
    `
  );
}

function buildAuthenticatedSessionResponse(): Response {
  return new Response(
    JSON.stringify({
      authenticated: true,
      permissions: {
        canPlan: true,
        canRun: true,
        canEditEdges: true,
        canPersistGraphDraft: true,
        canManagePlugins: false,
        canManageRBAC: false,
      },
    }),
    {
      status: 200,
      headers: jsonHeaders,
    }
  );
}

function buildWorkspaceContextResponse(): Response {
  return new Response(
    JSON.stringify({
      defaultWorkspace: {
        tenantId: 'tenant-a',
        projectId: 'project-a',
        projectName: 'Analytics',
        environmentId: 'dev',
      },
      availableWorkspaces: [
        {
          tenantId: 'tenant-a',
          projectId: 'project-a',
          projectName: 'Analytics',
          environmentId: 'dev',
        },
      ],
      deploymentScope: {
        targetAdapter: 'temporal',
        availableTargetAdapters: ['temporal'],
      },
    }),
    {
      status: 200,
      headers: jsonHeaders,
    }
  );
}

function buildEmptyJsonResponse(status = 200): Response {
  return new Response(JSON.stringify({}), {
    status,
    headers: jsonHeaders,
  });
}

function buildAuthenticatedRouteResponse(url: string): Response | undefined {
  if (url.endsWith('/session')) {
    return buildAuthenticatedSessionResponse();
  }

  if (url.endsWith('/workspace/context')) {
    return buildWorkspaceContextResponse();
  }

  return undefined;
}

function stubAuthenticatedSessionFetch(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    return buildAuthenticatedRouteResponse(String(input)) ?? buildEmptyJsonResponse();
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function stubMissingSessionRouteFetch(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/session')) {
      return new Response(
        JSON.stringify({
          error: {
            type: 'not_found',
            reason: 'route_not_registered',
          },
        }),
        {
          status: 404,
          headers: jsonHeaders,
        }
      );
    }

    return buildEmptyJsonResponse();
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('app routes', () => {
  let container: HTMLDivElement;
  let root: Root;
  let previousActEnvironment: boolean | undefined;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    const globalObject = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
    previousActEnvironment = globalObject.IS_REACT_ACT_ENVIRONMENT;
    globalObject.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockUsePublishedRouteBootstrap.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    consoleErrorSpy.mockRestore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();

    const globalObject = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
    if (previousActEnvironment === undefined) {
      Reflect.deleteProperty(globalObject, 'IS_REACT_ACT_ENVIRONMENT');
    } else {
      globalObject.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
    }
  });

  it('redirects protected routes to login when session resolution is unavailable', async () => {
    const router = createMemoryRouter(createAppRoutes(), {
      initialEntries: ['/canvas'],
    });
    const queryClient = createTestQueryClient();

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      );
    });

    await waitForReactQuery(() => container.textContent?.includes('Login required') === true, {
      description: 'login gate fallback',
    });

    expect(container.textContent).toContain('Login required');
  });

  it.each(['server', 'schema', 'local'] as const)(
    'keeps %s session failure recovery neutral through the real query and route boundaries',
    async (failure) => {
      vi.stubGlobal('fetch', buildSessionFailureFetch(failure));
      const router = createMemoryRouter(createAppRoutes(), { initialEntries: ['/canvas'] });
      const queryClient = createTestQueryClient();
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
          </QueryClientProvider>
        );
      });
      await waitForReactQuery(() => container.textContent?.includes('Login required') === true, {
        description: `${failure} admission recovery`,
      });
      expect(router.state.location.state).toEqual({ reason: 'session_check_failed' });
      expect(container.textContent).toContain('Session check failed. Retry the protected route.');
      expect(container.textContent).not.toContain('transport error');
      expect(container.textContent).not.toContain('Private diagnostic detail');
      expect(container.querySelector('[data-slot="app-shell-frame"]')).toBeNull();
      expect(container.querySelector('a')?.getAttribute('href')).toBe('/canvas');
    }
  );

  it.each(['json', 'stream'] as const)(
    'stops at an unreadable %s session body through the real route boundary',
    async (failure) => {
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/session')) {
          return new Response(
            failure === 'json'
              ? '{Private invalid session'
              : new ReadableStream({
                  start(controller) {
                    controller.error(new TypeError('Private stream failure'));
                  },
                }),
            {
              status: 200,
              headers: jsonHeaders,
            }
          );
        }
        return buildAuthenticatedRouteResponse(url) ?? buildEmptyJsonResponse();
      });
      vi.stubGlobal('fetch', fetchMock);
      const router = createMemoryRouter(createAppRoutes(), { initialEntries: ['/canvas'] });
      const queryClient = createTestQueryClient();

      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
          </QueryClientProvider>
        );
      });
      await waitForReactQuery(() => container.textContent?.includes('Login required') === true, {
        description: 'unreadable session body recovery',
      });

      expect(
        fetchMock.mock.calls.some(([input]) => String(input).endsWith('/workspace/context'))
      ).toBe(false);
      expect(router.state.location.state).toEqual({ reason: 'session_check_failed' });
      expect(container.textContent).toContain('Session check failed. Retry the protected route.');
      expect(container.textContent).not.toContain('Private');
      expect(container.querySelector('[data-slot="app-shell-frame"]')).toBeNull();
      expect(container.querySelector('a')?.getAttribute('href')).toBe('/canvas');
    }
  );

  it('uses neutral recovery for an older transport_error browser-history entry', async () => {
    const router = createMemoryRouter(createAppRoutes(), {
      initialEntries: [
        { pathname: '/login', search: '?returnTo=%2Fcanvas', state: { reason: 'transport_error' } },
      ],
    });
    const queryClient = createTestQueryClient();
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      );
    });
    expect(container.textContent).toContain('Session check failed. Retry the protected route.');
    expect(container.textContent).not.toContain('transport error');
  });

  it('shows protected runtime unavailable guidance when session route is not mounted', async () => {
    stubMissingSessionRouteFetch();
    const router = createMemoryRouter(createAppRoutes(), {
      initialEntries: ['/canvas'],
    });
    const queryClient = createTestQueryClient();

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      );
    });

    await waitForReactQuery(
      () =>
        container.textContent?.includes(
          'Protected runtime session route is unavailable. Verify OIDC/API runtime posture.'
        ) === true,
      {
        description: 'runtime unavailable login guidance',
      }
    );

    expect(container.textContent).toContain('Login required');
  });

  it('settles the startup gate for the public login route without resolving workspace runtime', async () => {
    vi.useFakeTimers();
    mountBootstrapDom();
    startBootstrapScreen();
    setBootstrapStepStatus(createHydrationCompleteBootstrapCommand());
    const router = createMemoryRouter(createAppRoutes(), {
      initialEntries: ['/login?returnTo=%2F'],
    });

    await act(async () => {
      root.render(
        <AppProviders>
          <RouterProvider router={router} />
        </AppProviders>
      );
    });

    await waitForReactQuery(() => container.textContent?.includes('Login required') === true, {
      description: 'public login route',
    });
    await act(async () => {
      vi.advanceTimersByTime(120);
    });

    expect(document.getElementById('app-loading-screen')).toBeNull();
    expect(container.textContent).toContain('VITE_API_BEARER_TOKEN_REFRESH_URL');
    expect(mockUsePublishedRouteBootstrap).not.toHaveBeenCalled();
  });

  it('recovers a configured local bearer session from the login route and returns to the protected route', async () => {
    const refreshUrl = 'http://auth.example/__dvt/local-protected-runtime/token';
    vi.stubEnv('VITE_API_BEARER_TOKEN_REFRESH_URL', refreshUrl);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url === refreshUrl) {
        return new Response(JSON.stringify({ bearerToken: 'fresh-dev-bearer-token' }), {
          status: 200,
          headers: jsonHeaders,
        });
      }

      return buildAuthenticatedRouteResponse(url) ?? buildEmptyJsonResponse();
    });
    vi.stubGlobal('fetch', fetchMock);
    const capabilitiesPort = {
      loadCapabilities: vi.fn().mockResolvedValue({
        apiVersion: '1.0.0',
        minFrontendVersion: '1.0.0',
        plugins: {},
      }),
    };
    const router = createMemoryRouter(createAppRoutes(), {
      initialEntries: ['/login?returnTo=%2Fcanvas'],
    });

    await act(async () => {
      root.render(
        <AppProviders overrides={{ ...createAppServicesTestOverrides(), capabilitiesPort }}>
          <RouterProvider router={router} />
        </AppProviders>
      );
    });

    await waitForReactQuery(() => container.textContent?.includes('Login required') === true, {
      description: 'public login route',
    });
    const recoveryButton = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Start local dev session')
    );

    expect(recoveryButton).toBeInstanceOf(HTMLButtonElement);

    await act(async () => {
      fireEvent.click(recoveryButton as HTMLButtonElement);
      await Promise.resolve();
    });

    await waitForReactQuery(
      () => container.querySelector('[data-slot="app-shell-frame"]') !== null,
      {
        description: 'protected shell after local session recovery',
      }
    );

    expect(router.state.location.pathname).toBe('/canvas');
    expect(fetchMock).toHaveBeenCalledWith(refreshUrl, {
      method: 'POST',
      headers: { Accept: 'application/json' },
    });
  });

  it('keeps the user on login when local bearer session recovery fails', async () => {
    const refreshUrl = 'http://auth.example/__dvt/local-protected-runtime/token';
    vi.stubEnv('VITE_API_BEARER_TOKEN_REFRESH_URL', refreshUrl);
    const fetchMock = vi.fn(async () => buildEmptyJsonResponse(500));
    vi.stubGlobal('fetch', fetchMock);
    const router = createMemoryRouter(createAppRoutes(), {
      initialEntries: ['/login?returnTo=%2Fcanvas'],
    });

    await act(async () => {
      root.render(
        <AppProviders overrides={createAppServicesTestOverrides()}>
          <RouterProvider router={router} />
        </AppProviders>
      );
    });

    await waitForReactQuery(() => container.textContent?.includes('Login required') === true, {
      description: 'public login route',
    });
    const recoveryButton = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Start local dev session')
    );

    expect(recoveryButton).toBeInstanceOf(HTMLButtonElement);

    await act(async () => {
      fireEvent.click(recoveryButton as HTMLButtonElement);
      await Promise.resolve();
    });

    await waitForReactQuery(
      () =>
        container.textContent?.includes(
          'Local session recovery did not return a usable bearer token'
        ) === true,
      {
        description: 'local session recovery failure',
      }
    );

    expect(router.state.location.pathname).toBe('/login');
    expect(fetchMock).toHaveBeenCalledWith(refreshUrl, {
      method: 'POST',
      headers: { Accept: 'application/json' },
    });
  });

  it('revalidates an interrupted workspace in place and preserves the document URL and state', async () => {
    const requests = stubAuthenticatedSessionFetch();
    const routes = createAppRoutes();
    const scope = { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'dev' };
    const loaded = (): number =>
      requests.mock.calls.filter(([url]) => String(url).endsWith('/workspace/context')).length;
    function Interrupted(): JSX.Element {
      if (loaded() < 2)
        throw new WorkspaceScopeSelectionError('workspace_scope_unresolved', scope, scope);
      return <div data-slot="recovered-document" />;
    }
    findChildRouteByPath(getRootRoute(routes), 'canvas')!.element = <Interrupted />;
    const entry = { pathname: '/canvas', search: '?document=orders', state: { model: 'a24' } };
    const router = createMemoryRouter(routes, { initialEntries: [entry] });
    await act(async () =>
      root.render(
        <AppProviders overrides={createAppServicesTestOverrides()}>
          <RouterProvider router={router} />
        </AppProviders>
      )
    );
    const retry = container.querySelector<HTMLButtonElement>('[data-slot="workspace-scope-retry"]');
    expect(retry).not.toBeNull();
    await act(async () => retry!.click());
    expect(loaded()).toBe(2);
    expect(router.state.location).toMatchObject(entry);
    expect(container.querySelector('[data-slot="recovered-document"]')).not.toBeNull();
  });

  it('renders the canvas route when app providers are present', async () => {
    stubAuthenticatedSessionFetch();
    const capabilitiesPort = {
      loadCapabilities: vi.fn().mockResolvedValue({
        apiVersion: '1.0.0',
        minFrontendVersion: '1.0.0',
        plugins: {},
      }),
    };
    const router = createMemoryRouter(createAppRoutes(), {
      initialEntries: ['/canvas'],
    });

    await act(async () => {
      root.render(
        <AppProviders overrides={{ ...createAppServicesTestOverrides(), capabilitiesPort }}>
          <RouterProvider router={router} />
        </AppProviders>
      );
    });

    await waitForReactQuery(
      () => container.querySelector('[data-slot="app-shell-frame"]') !== null,
      {
        description: 'app shell frame',
      }
    );

    expect(container.querySelector('[data-slot="app-route-error-boundary"]')).toBeNull();
    expect(container.textContent).not.toContain('Unexpected Application Error!');
    expect(container.querySelector('[data-slot="shell-active-surface"]')).toBeNull();
    expect(readLeftNavigationCaptions(container)).toEqual([
      'Canvas',
      'Runs',
      'Entities',
      'Local data',
      'Manage projects',
    ]);
    const more = container.querySelector<HTMLButtonElement>('[data-slot="shell-more-navigation"]')!;
    await act(async () => {
      fireEvent.click(more);
    });
    const secondary = document.querySelector('[data-slot="shell-more-destinations"]')!;
    expect(readLeftNavigationCaptions(secondary)).toEqual(['Templates', 'Plugins', 'Admin']);
    expect(capabilitiesPort.loadCapabilities).toHaveBeenCalledTimes(1);
  });

  it('keeps retired Canvas workbench route shapes out of active routing', () => {
    const rootRoute = getRootRoute(createAppRoutes());

    expect(findChildRouteByPath(rootRoute, 'canvas/:workbenchTab')).toBeUndefined();
    expect(findChildRouteByPath(rootRoute, 'canvas/*')).toBeUndefined();
  });

  it(
    'waits for backend plugin capabilities before redirecting direct plugin routes',
    async () => {
      stubAuthenticatedSessionFetch();
      const capabilitiesPort = {
        loadCapabilities: vi.fn(() => new Promise<CapabilitiesResponse>(() => {})),
      };
      const router = createMemoryRouter(createAppRoutes(), {
        initialEntries: ['/cost'],
      });

      await act(async () => {
        root.render(
          <AppProviders overrides={{ ...createAppServicesTestOverrides(), capabilitiesPort }}>
            <RouterProvider router={router} />
          </AppProviders>
        );
      });

      await waitForReactQuery(
        () =>
          container.querySelector('[data-slot="plugin-route-module-loading"]')?.textContent ===
          'Loading view…',
        {
          description: 'pending backend plugin capability route guard',
          timeoutMs: ROUTE_INTEGRATION_TIMEOUT_MS,
        }
      );

      expect(router.state.location.pathname).toBe('/cost');
      expect(capabilitiesPort.loadCapabilities).toHaveBeenCalledTimes(1);
    },
    ROUTE_INTEGRATION_TIMEOUT_MS
  );

  it('declares bootstrap contracts for the active route set in route metadata', () => {
    const rootRoute = getRootRoute(createAppRoutes());
    const redirectRoute = findChildRouteById(rootRoute, 'shell.default-core-redirect');
    const canvasRoute = findChildRouteByPath(rootRoute, 'canvas');
    const lineageRoute = findChildRouteByPath(rootRoute, 'lineage');
    const codeRoute = findChildRouteByPath(rootRoute, 'code');
    const diffRoute = findChildRouteByPath(rootRoute, 'diff');
    const artifactsRoute = findChildRouteByPath(rootRoute, 'artifacts');
    const runsRoute = findChildRouteByPath(rootRoute, 'runs');
    const costRoute = findChildRouteByPath(rootRoute, 'cost');
    const pluginsRoute = findChildRouteByPath(rootRoute, 'plugins');
    const adminRoute = findChildRouteByPath(rootRoute, 'admin');

    expect(redirectRoute?.id).toBe('shell.default-core-redirect');
    expect(redirectRoute?.handle).toMatchObject({
      routeBootstrap: {
        mode: 'published',
        initialPresentation: {
          detail: 'Selecting initial workspace route',
        },
      },
    });
    expect(canvasRoute?.id).toBe('dbt.canvas');
    expect(canvasRoute?.handle).toEqual({
      routeBootstrap: CANVAS_ROUTE_BOOTSTRAP_HANDLE,
    });
    expect(findChildRouteByPath(rootRoute, 'canvas/:workbenchTab')).toBeUndefined();
    expect(codeRoute).toBeUndefined();
    expect(lineageRoute).toBeUndefined();
    expect(diffRoute).toBeUndefined();
    expect(artifactsRoute).toBeUndefined();
    expectPublishedRouteBootstrap(runsRoute, costRoute);
    expectStaticRouteBootstrap(pluginsRoute, adminRoute);
  });

  it('contains plugin route render failures below the application shell', () => {
    const rootRoute = getRootRoute(createAppRoutes());
    const pluginRoutes = rootRoute.children?.filter((route) =>
      ['monitoring.runs', 'cost.dashboard'].includes(route.id ?? '')
    );

    expect(pluginRoutes).toHaveLength(2);
    expect(pluginRoutes?.every((route) => route.errorElement != null)).toBe(true);
  });

  it(
    'publishes the default redirect route through explicit route bootstrap ownership',
    async () => {
      stubAuthenticatedSessionFetch();
      const capabilitiesPort = {
        loadCapabilities: vi.fn().mockResolvedValue({
          apiVersion: '1.0.0',
          minFrontendVersion: '1.0.0',
          plugins: {},
        }),
      };
      const router = createMemoryRouter(createAppRoutes(), {
        initialEntries: ['/'],
      });

      await act(async () => {
        root.render(
          <AppProviders overrides={{ ...createAppServicesTestOverrides(), capabilitiesPort }}>
            <RouterProvider router={router} />
          </AppProviders>
        );
      });

      await waitForReactQuery(
        () =>
          mockUsePublishedRouteBootstrap.mock.calls.some(
            ([routeId, presentation]) =>
              routeId === 'shell.default-core-redirect' &&
              presentation &&
              typeof presentation === 'object' &&
              (presentation as { status?: string }).status === 'pending' &&
              (presentation as { detail?: string }).detail === 'Selecting initial workspace route'
          ),
        {
          description: 'default redirect route bootstrap publication',
          timeoutMs: ROUTE_INTEGRATION_TIMEOUT_MS,
        }
      );
    },
    ROUTE_INTEGRATION_TIMEOUT_MS
  );
});

function buildSessionFailureFetch(
  failure: 'server' | 'schema' | 'local'
): (input: RequestInfo | URL) => Promise<Response> {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/session') && failure === 'server') return buildEmptyJsonResponse(500);
    if (url.endsWith('/session') && failure === 'local') {
      throw new Error('Private diagnostic detail');
    }
    if (url.endsWith('/workspace/context') && failure === 'schema') {
      return buildEmptyJsonResponse();
    }
    return buildAuthenticatedRouteResponse(url) ?? buildEmptyJsonResponse();
  });
}

function expectPublishedRouteBootstrap(
  runsRoute: ReturnType<typeof findChildRouteByPath>,
  costRoute: ReturnType<typeof findChildRouteByPath>
): void {
  expect(runsRoute?.id).toBe('monitoring.runs');
  expect(runsRoute?.handle).toMatchObject({
    routeBootstrap: {
      mode: 'published',
    },
  });
  expect(costRoute?.id).toBe('cost.dashboard');
  expect(costRoute?.handle).toMatchObject({
    routeBootstrap: {
      mode: 'published',
    },
  });
}

function expectStaticRouteBootstrap(
  pluginsRoute: ReturnType<typeof findChildRouteByPath>,
  adminRoute: ReturnType<typeof findChildRouteByPath>
): void {
  expect(pluginsRoute?.id).toBe('shell.plugins');
  expect(pluginsRoute?.handle).toMatchObject({
    routeBootstrap: {
      mode: 'static',
    },
  });
  expect(adminRoute?.id).toBe('shell.admin');
  expect(adminRoute?.handle).toMatchObject({
    routeBootstrap: {
      mode: 'static',
    },
  });
}
