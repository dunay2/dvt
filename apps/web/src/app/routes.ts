import {
  Fragment,
  Suspense,
  createElement,
  lazy,
  useEffect,
  type ComponentType,
  type ReactNode,
} from 'react';
import { WorkbenchDocuments } from './components/shell/WorkbenchDocuments';
import { Navigate, createBrowserRouter, matchRoutes, type RouteObject } from 'react-router';

import AppRouteErrorBoundary from './AppRouteErrorBoundary';
import { protectedNavigation, RoutedAuthGate, SessionChecking } from './bootstrap/AuthRouteGate';
import { createDeferredView, DeferredViewLoading, prepareView } from './plugins/createDeferredView';
import { completeBootstrapScreen, setBootstrapStepStatus } from './bootstrap/appBootstrapScreen';
import StaticRouteBootstrapBoundary from './bootstrap/StaticRouteBootstrapBoundary';
import {
  type AppRouteHandle,
  createPendingRouteBootstrapPresentation,
  createPublishedRouteBootstrapHandle,
  createStaticRouteBootstrapHandle,
} from './bootstrap/routeBootstrapContract';
import { getRouteBootstrapRegistration } from './bootstrap/routeBootstrapRegistration';
import { usePublishedRouteBootstrap } from './bootstrap/usePublishedRouteBootstrap';
import type { ViewContribution } from './plugins/contracts/PluginManifest';
import { getRouteViews } from './plugins/registry';
import Root from './Root';
import { useShellRuntime } from './shell/useShellRuntime';
import AdminView from './views/AdminView';
import LoginView from './views/LoginView';
import PluginsView from './views/PluginsView';
import SqlView from './views/SqlView';

const SemanticWorkbenchLab = lazy(() => import('./labs/SemanticWorkbenchLab'));
const RelationalCompositionLab = lazy(() => import('./labs/RelationalCompositionLab'));
const ProjectsView = createDeferredView(() => import('./views/projects/ProjectsView'));
const EntitiesView = createDeferredView(() => import('./views/entities/EntitiesView'));
const LocalDataView = createDeferredView(() => import('./views/localData/LocalDataView'));

function normalizeChildPath(path: string): string {
  return path.startsWith('/') ? path.slice(1) : path;
}

function PluginAvailabilityGuard({
  pluginId,
  children,
}: Readonly<{ pluginId: string; children: ReactNode }>) {
  const { capabilitiesQuery, enabledPluginIds, defaultCoreViewPath } = useShellRuntime();
  const capabilityProbePending =
    capabilitiesQuery.isPending && !capabilitiesQuery.data && !capabilitiesQuery.isError;

  if (!enabledPluginIds.has(pluginId)) {
    if (capabilityProbePending) {
      return createElement(DeferredViewLoading);
    }

    return createElement(Navigate, {
      to: defaultCoreViewPath,
      replace: true,
    });
  }

  return createElement(Fragment, null, children);
}

const DEFAULT_CORE_REDIRECT_ROUTE_ID = 'shell.default-core-redirect';
const DEFAULT_CORE_REDIRECT_PENDING_DETAIL = 'Selecting initial workspace route';
const DEFAULT_CORE_REDIRECT_PRESENTATION = createPendingRouteBootstrapPresentation(
  DEFAULT_CORE_REDIRECT_PENDING_DETAIL
);

function DefaultCoreRouteRedirect() {
  usePublishedRouteBootstrap(DEFAULT_CORE_REDIRECT_ROUTE_ID, DEFAULT_CORE_REDIRECT_PRESENTATION);
  const { defaultCoreViewPath } = useShellRuntime();

  return createElement(Navigate, { to: defaultCoreViewPath, replace: true });
}

function PublicRouteBootstrapBoundary({ children }: Readonly<{ children: ReactNode }>) {
  useEffect(() => {
    setBootstrapStepStatus({
      step: 'capabilities',
      status: 'complete',
      detail: 'Runtime capabilities are not required for this public route.',
    });
    setBootstrapStepStatus({
      step: 'health',
      status: 'complete',
      detail: 'Platform health is not required for this public route.',
    });
    setBootstrapStepStatus({
      step: 'route',
      status: 'complete',
      detail: 'Public route is ready.',
    });
    globalThis.setTimeout(() => {
      completeBootstrapScreen();
    }, 0);
  }, []);

  return createElement(Fragment, null, children);
}

function createStaticShellRouteHandle(routeLabel: string): AppRouteHandle {
  return {
    routeBootstrap: createStaticRouteBootstrapHandle({
      pendingDetail: `Preparing ${routeLabel} route`,
      readyDetail: `${routeLabel} is ready`,
    }),
  };
}

function withRouteBootstrapBoundary(
  routeId: string,
  routeHandle: AppRouteHandle,
  child: ReactNode
): ReactNode {
  const registration = getRouteBootstrapRegistration(routeId, routeHandle);
  if (registration?.routeBootstrap.mode !== 'static') {
    return child;
  }

  return createElement(StaticRouteBootstrapBoundary, {
    registration,
    children: child,
  });
}

function requireViewRouteHandle(view: ViewContribution): AppRouteHandle {
  if (view.handle) {
    return view.handle;
  }

  throw new Error(`View contribution ${view.id} must declare handle.routeBootstrap explicitly.`);
}

function createPluginRoute(
  routeId: string,
  pluginId: string,
  component: ComponentType,
  routeHandle: AppRouteHandle
): RouteObject['element'] {
  return createElement(
    Suspense,
    { fallback: createElement(DeferredViewLoading) },
    createElement(PluginAvailabilityGuard, {
      pluginId,
      children: withRouteBootstrapBoundary(routeId, routeHandle, createElement(component)),
    })
  );
}

type Destination = RouteObject & { view: ComponentType };

function createStaticShellRoutes(pluginRoutePaths: ReadonlySet<string | undefined>): Destination[] {
  return [
    {
      id: 'shell.projects',
      path: 'projects',
      component: ProjectsView,
      routeHandle: createStaticShellRouteHandle('Projects'),
    },
    {
      id: 'shell.sql',
      path: 'sql',
      component: SqlView,
      routeHandle: createStaticShellRouteHandle('SQL worksheet'),
    },
    {
      id: 'shell.entities',
      path: 'entities',
      component: EntitiesView,
      routeHandle: createStaticShellRouteHandle('Entities'),
    },
    {
      id: 'shell.local-data',
      path: 'local-data',
      component: LocalDataView,
      routeHandle: createStaticShellRouteHandle('Local data'),
    },
    {
      id: 'shell.plugins',
      path: 'plugins',
      component: PluginsView,
      routeHandle: createStaticShellRouteHandle('Plugins'),
    },
    {
      id: 'shell.admin',
      path: 'admin',
      component: AdminView,
      routeHandle: createStaticShellRouteHandle('Admin'),
    },
  ]
    .filter((route) => !pluginRoutePaths.has(route.path))
    .map<Destination>((route) => ({
      id: route.id,
      path: route.path,
      handle: route.routeHandle,
      view: route.component,
      element: createElement(
        Suspense,
        { fallback: createElement(DeferredViewLoading) },
        withRouteBootstrapBoundary(route.id, route.routeHandle, createElement(route.component))
      ),
    }));
}

function workspaceDestinations(): Destination[] {
  const pluginRoutes = getRouteViews().map<Destination>((view) => {
    const routeHandle = requireViewRouteHandle(view);
    return {
      id: view.id,
      path: normalizeChildPath(view.path),
      element: createPluginRoute(view.id, view.pluginId, view.component, routeHandle),
      errorElement: createElement(AppRouteErrorBoundary),
      handle: routeHandle,
      view: view.component,
    };
  });
  const pluginRoutePaths = new Set(pluginRoutes.map((route) => route.path).filter(Boolean));
  const routes = [...pluginRoutes, ...createStaticShellRoutes(pluginRoutePaths)];
  const canvas = routes.find((route) => route.path === 'canvas');
  const sql = routes.find((route) => route.path === 'sql');
  if (canvas && sql) {
    const documents = { canvas: canvas.element, sql: sql.element };
    canvas.element = createElement(WorkbenchDocuments, { ...documents, active: 'canvas' });
    sql.element = createElement(WorkbenchDocuments, { ...documents, active: 'sql' });
    sql.errorElement = canvas.errorElement;
  }
  return routes;
}

export function createAppRoutes(): RouteObject[] {
  const destinations = workspaceDestinations();
  const navigation = protectedNavigation((url) => {
    const target = matchRoutes(destinations, url.pathname)?.at(-1);
    return target && prepareView(target.route.view);
  });
  return [
    {
      path: '/',
      ...navigation,
      hydrateFallbackElement: createElement(SessionChecking),
      element: createElement(RoutedAuthGate, { children: createElement(Root) }),
      errorElement: createElement(AppRouteErrorBoundary),
      children: [
        {
          id: DEFAULT_CORE_REDIRECT_ROUTE_ID,
          index: true,
          handle: {
            routeBootstrap: createPublishedRouteBootstrapHandle({
              pendingDetail: DEFAULT_CORE_REDIRECT_PENDING_DETAIL,
            }),
          },
          element: createElement(DefaultCoreRouteRedirect),
        },
        ...destinations,
      ],
    },
    {
      path: '/login',
      element: createElement(PublicRouteBootstrapBoundary, {
        children: createElement(LoginView),
      }),
    },
    {
      path: '/lab/semantic-workbench',
      errorElement: createElement(AppRouteErrorBoundary),
      element: createElement(PublicRouteBootstrapBoundary, {
        children: createElement(
          Suspense,
          { fallback: createElement(DeferredViewLoading) },
          createElement(SemanticWorkbenchLab)
        ),
      }),
    },
    {
      path: '/lab/relational-composition',
      errorElement: createElement(AppRouteErrorBoundary),
      element: createElement(PublicRouteBootstrapBoundary, {
        children: createElement(
          Suspense,
          { fallback: createElement(DeferredViewLoading) },
          createElement(RelationalCompositionLab)
        ),
      }),
    },
  ];
}

export function createAppRouter() {
  return createBrowserRouter(createAppRoutes());
}
