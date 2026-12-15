/** Owned concern: compose the Raven shell frame and publish root bootstrap posture. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Outlet, useLocation, useNavigation } from 'react-router';
import {
  buildShellHealthPresentationModel,
  type PlatformHealthCapabilityApi,
  usePlatformHealthSnapshotQuery,
} from '../capabilities/platform-health';

import LeftNavigation from './components/LeftNavigation';
import ShellHealthBanner from './components/ShellHealthBanner';
import TopAppBar from './components/TopAppBar';
import AppShellFrame, { APP_SHELL_MAIN_CONTENT_ID } from './components/shell/AppShellFrame';
import BottomOperationalDrawer from './components/shell/BottomOperationalDrawer';
import { ShellOperationalWorkspace } from './components/shell/ShellOperationalWorkspace';
import { useOperationalDrawerContributionStore } from './components/shell/operationalDrawerContributionStore';
import type { ShellOperationalView } from './components/shell/types';
import { ShellRouteHeadingProvider } from './components/shell/ShellRouteHeading';
import { WorkspaceScopeGuardProvider } from './components/shell/WorkspaceScopeGuard';
import { WorkbenchHeaderProvider } from './components/shell/WorkbenchHeader';
import { AuthRouteSurface } from './bootstrap/AuthRouteGate';
import { resolveShellTopBarCopy } from './components/shell/copy';
import {
  createCapabilitiesFallbackBootstrapCommand,
  createCapabilitiesPendingBootstrapCommand,
  createCapabilitiesReadyBootstrapCommand,
  createHealthDegradedBootstrapCommand,
  createHealthFailedBootstrapCommand,
  createHealthPendingBootstrapCommand,
  createHealthReadyBootstrapCommand,
  createRouteBootstrapStepCommand,
} from './bootstrap/appBootstrapCommands';
import { resolveAppBootstrapCopy } from './bootstrap/appBootstrapCopy';
import { isBootstrapStepStartupAllowed } from './bootstrap/appBootstrapPresentation';
import { completeBootstrapScreen, setBootstrapStepStatus } from './bootstrap/appBootstrapScreen';
import {
  getPublishedRouteBootstrapPresentation,
  subscribeRouteBootstrapPresentations,
} from './bootstrap/routeBootstrapRegistry';
import { detectBrowserLocale } from './browserLocale';
import { RouteBootstrapActiveRegistrationMissingError } from './bootstrap/routeBootstrapErrors';
import {
  createInitialRouteBootstrapStartupReadinessState,
  resolveRouteBootstrapStartupReadiness,
} from './bootstrap/routeBootstrapStartupReadiness';
import { useActiveRouteBootstrapRegistration } from './bootstrap/useActiveRouteBootstrapRegistration';
import { useCapabilitiesQuery } from './queries/useCapabilitiesQuery';
import {
  buildRootBootstrapOperabilityTransition,
  buildRootPlatformHealthDegradedEvent,
} from './rootOperabilityModel';
import { useFrontendOperabilityTransitionRecorder } from './services/AppServicesContext';
import { useFrontendOperabilityTransition } from './services/operability/useFrontendOperabilityTransition';
import { ShellOperationalRail } from './components/shell/ShellOperationalRail';
import { isCanvasRoute } from './shell/shellNavigationDisposition';
import { buildShellRuntimeState } from './shell/shellRuntimeModel';
import { resolveShellRouteHeading } from './shell/shellNavigationModel';
import { useCanvasInteractionStore } from './stores/canvasInteractionStore';
import { usePlatformConnectionStore } from './stores/platformConnectionStore';
import { useUiLayoutStore } from './stores/uiLayoutStore';
import { useApplicationLanguageStore } from './stores/applicationLanguageStore';
import '@xyflow/react/dist/style.css';

function focusRoute(pathname: string): void {
  const pane = document.activeElement?.closest('[data-route-document]');
  if (pane?.getAttribute('data-route-document') === pathname) return;
  document.getElementById(APP_SHELL_MAIN_CONTENT_ID)?.focus({ preventScroll: true });
}

type RootShellProps = {
  readonly navigationPending?: boolean;
  readonly platformHealthCapability?: PlatformHealthCapabilityApi;
};

export function RootShell({ platformHealthCapability, navigationPending }: RootShellProps = {}) {
  const location = useLocation();
  const [operationalView, setOperationalView] = useState<ShellOperationalView | null>(null);
  const previousPathnameRef = useRef(location.pathname);
  const focusMode = useUiLayoutStore((state) => state.focusMode);
  const bottomDrawerHeight = useUiLayoutStore((state) => state.bottomDrawerHeight);
  const setBottomDrawerHeight = useUiLayoutStore((state) => state.setBottomDrawerHeight);
  const bottomDrawerVisible = useUiLayoutStore((state) => state.bottomDrawerVisible);
  const hasDrawerTabs = useOperationalDrawerContributionStore(
    (state) => (state.contribution?.tabs.length ?? 0) > 0
  );
  const closeCanvasContextualWorkbench = useCanvasInteractionStore(
    (state) => state.closeContextualWorkbench
  );
  const connectionStatus = usePlatformConnectionStore((state) => state.connectionStatus);
  const applicationLanguage = useApplicationLanguageStore((state) => state.language);
  const setConnectionStatus = usePlatformConnectionStore((state) => state.setConnectionStatus);
  const capabilitiesQuery = useCapabilitiesQuery();
  const frontendOperabilityTransitionRecorder = useFrontendOperabilityTransitionRecorder();
  const platformHealth = usePlatformHealthSnapshotQuery(platformHealthCapability);
  const shellHealth = buildShellHealthPresentationModel({
    data: platformHealth.data,
    isError: platformHealth.isError,
    error: platformHealth.error,
    isPending: platformHealth.isPending,
    isFetching: platformHealth.isFetching,
    failureCount: platformHealth.failureCount,
    dataUpdatedAt: platformHealth.dataUpdatedAt,
    errorUpdatedAt: platformHealth.errorUpdatedAt,
  });
  const bootstrapLocale = applicationLanguage || detectBrowserLocale();
  const shellCopy = useMemo(() => resolveShellTopBarCopy(bootstrapLocale), [bootstrapLocale]);
  const appBootstrapCopy = useMemo(
    () => resolveAppBootstrapCopy(bootstrapLocale),
    [bootstrapLocale]
  );
  const activeRouteBootstrapRegistration = useActiveRouteBootstrapRegistration(undefined, {
    locale: bootstrapLocale,
  });

  useEffect(() => {
    if (previousPathnameRef.current === location.pathname) {
      return;
    }

    previousPathnameRef.current = location.pathname;
    setOperationalView(null);
    focusRoute(location.pathname);
  }, [location.pathname]);
  const getRouteBootstrapSnapshot = () =>
    readRootRouteBootstrapSnapshot(activeRouteBootstrapRegistration, bootstrapLocale);
  const routeBootstrapPresentation = useSyncExternalStore(
    subscribeRouteBootstrapPresentations,
    getRouteBootstrapSnapshot,
    getRouteBootstrapSnapshot
  );
  const shellHealthRestState = shellHealth.connectionState?.rest;
  const isInitialCapabilitiesBootstrapPending =
    capabilitiesQuery.isPending && !capabilitiesQuery.data && !capabilitiesQuery.isError;
  const routeBootstrapStartupReadinessRef = useRef(
    createInitialRouteBootstrapStartupReadinessState()
  );
  const bootstrapOperabilityActiveRef = useRef(true);
  const navigationModel = useMemo(
    () => buildShellRuntimeState(capabilitiesQuery.data, applicationLanguage).navigationModel,
    [applicationLanguage, capabilitiesQuery.data]
  );
  const routeHeading = resolveShellRouteHeading(navigationModel, location.pathname);
  const bootstrapOperabilityTransition = useMemo(
    () =>
      buildRootBootstrapOperabilityTransition({
        bootstrapActive: bootstrapOperabilityActiveRef.current,
        capabilitiesFailed: capabilitiesQuery.isError,
        capabilitiesReady: Boolean(capabilitiesQuery.data),
        platformHealthFailed: platformHealth.isError,
        platformRestState: shellHealthRestState,
      }),
    [
      capabilitiesQuery.data,
      capabilitiesQuery.isError,
      platformHealth.isError,
      shellHealthRestState,
    ]
  );
  const platformHealthDegradedEvent = useMemo(
    () => buildRootPlatformHealthDegradedEvent(shellHealthRestState),
    [shellHealthRestState]
  );

  useFrontendOperabilityTransition(
    frontendOperabilityTransitionRecorder,
    'root.bootstrap',
    bootstrapOperabilityTransition
  );
  useFrontendOperabilityTransition(
    frontendOperabilityTransitionRecorder,
    'root.platform-health',
    platformHealthDegradedEvent
  );
  useFrontendOperabilityTransition(frontendOperabilityTransitionRecorder, 'route.boundary', null);

  useEffect(() => {
    if (!isCanvasRoute(location.pathname) && location.pathname !== '/sql') {
      closeCanvasContextualWorkbench();
    }
  }, [closeCanvasContextualWorkbench, location.pathname]);

  useEffect(() => {
    if (shellHealth.connectionState === null) {
      return;
    }

    if (
      connectionStatus.rest === shellHealth.connectionState.rest &&
      connectionStatus.liveEvents === shellHealth.connectionState.liveEvents
    ) {
      return;
    }

    setConnectionStatus(shellHealth.connectionState);
  }, [connectionStatus, setConnectionStatus, shellHealth.connectionState]);

  useEffect(() => {
    if (isInitialCapabilitiesBootstrapPending) {
      setBootstrapStepStatus(createCapabilitiesPendingBootstrapCommand());
      return;
    }

    if (capabilitiesQuery.isError) {
      setBootstrapStepStatus(
        createCapabilitiesFallbackBootstrapCommand({ copy: appBootstrapCopy })
      );
      return;
    }

    setBootstrapStepStatus(createCapabilitiesReadyBootstrapCommand());
  }, [
    appBootstrapCopy,
    capabilitiesQuery.isError,
    capabilitiesQuery.isPending,
    capabilitiesQuery.data,
    isInitialCapabilitiesBootstrapPending,
  ]);

  useEffect(() => {
    if (shellHealth.isInitialHealthCheckPending) {
      setBootstrapStepStatus(createHealthPendingBootstrapCommand());
      return;
    }

    if (platformHealth.isError || shellHealthRestState === 'offline') {
      setBootstrapStepStatus(
        createHealthFailedBootstrapCommand({
          copy: appBootstrapCopy,
          detail: shellHealth.connectionDetail,
        })
      );
      return;
    }

    if (shellHealthRestState !== 'ok') {
      setBootstrapStepStatus(
        createHealthDegradedBootstrapCommand({
          copy: appBootstrapCopy,
          detail: shellHealth.connectionDetail,
        })
      );
      return;
    }

    setBootstrapStepStatus(
      createHealthReadyBootstrapCommand({
        copy: appBootstrapCopy,
        detail: shellHealth.connectionDetail,
      })
    );
  }, [
    appBootstrapCopy,
    platformHealth.isError,
    shellHealth.connectionDetail,
    shellHealthRestState,
    shellHealth.isInitialHealthCheckPending,
  ]);

  useEffect(() => {
    if (!activeRouteBootstrapRegistration) {
      return;
    }

    const routeBootstrapStartupReadiness = resolveRouteBootstrapStartupReadiness({
      activeRouteId: activeRouteBootstrapRegistration.routeId,
      capabilitiesColdStartPending: isInitialCapabilitiesBootstrapPending,
      capabilitiesPendingDetail: appBootstrapCopy.routeWaitingForCapabilitiesDetail,
      presentation: routeBootstrapPresentation,
      previousState: routeBootstrapStartupReadinessRef.current,
    });

    routeBootstrapStartupReadinessRef.current = routeBootstrapStartupReadiness.nextState;
    setBootstrapStepStatus(
      createRouteBootstrapStepCommand(routeBootstrapStartupReadiness.readiness)
    );

    if (
      isInitialCapabilitiesBootstrapPending ||
      !isBootstrapStepStartupAllowed(routeBootstrapStartupReadiness.readiness.status)
    ) {
      return;
    }

    bootstrapOperabilityActiveRef.current = false;
    completeBootstrapScreen();
  }, [
    capabilitiesQuery.isError,
    capabilitiesQuery.isPending,
    capabilitiesQuery.data,
    activeRouteBootstrapRegistration,
    appBootstrapCopy.routeWaitingForCapabilitiesDetail,
    isInitialCapabilitiesBootstrapPending,
    platformHealth.isError,
    routeBootstrapPresentation.detail,
    routeBootstrapPresentation.status,
    shellHealth.connectionDetail,
    shellHealth.connectionState,
    shellHealth.isInitialHealthCheckPending,
  ]);

  return (
    <AppShellFrame
      navigationPending={navigationPending}
      bottomDrawer={<BottomOperationalDrawer />}
      bottomDrawerHeight={bottomDrawerHeight}
      onBottomDrawerHeightChange={setBottomDrawerHeight}
      focusMode={focusMode}
      healthBanner={
        <ShellHealthBanner
          autoRefreshIntervalMs={shellHealth.pollingIntervalMs}
          connectionState={shellHealth.connectionState}
          detailMessage={shellHealth.connectionDetail}
          isFetching={shellHealth.isFetching}
          lastSettledAtMs={shellHealth.lastSettledAtMs}
          onRetry={() => {
            platformHealth.refetch().catch(() => undefined);
          }}
        />
      }
      leftNavigation={
        <LeftNavigation
          navigationModel={navigationModel}
          copy={shellCopy}
          operationalView={operationalView}
          onOperationalViewChange={setOperationalView}
        />
      }
      operationalBar={
        <ShellOperationalRail
          onCanvasRoute={isCanvasRoute(location.pathname)}
          operationalView={operationalView}
          onOperationalViewChange={setOperationalView}
          copy={shellCopy}
        />
      }
      operationalWorkspace={
        operationalView == null ? null : (
          <ShellOperationalWorkspace
            view={operationalView}
            copy={shellCopy}
            onReturnToWorkspace={() => setOperationalView(null)}
          />
        )
      }
      showBottomDrawer={
        location.pathname !== '/sql' &&
        hasDrawerTabs &&
        bottomDrawerVisible &&
        bottomDrawerHeight > 0
      }
      skipToMainContentLabel={shellCopy.skipToMainContent}
      topBar={
        <TopAppBar
          routeHeading={routeHeading}
          showCanvasWorkspaceIdentity={operationalView == null}
          showDrawerToggle={hasDrawerTabs && operationalView == null}
          connectionDetail={shellHealth.connectionDetail}
          connectionStateOverride={shellHealth.connectionState}
          isConnectionChecking={shellHealth.isInitialHealthCheckPending}
        />
      }
    >
      <ShellRouteHeadingProvider heading={routeHeading}>
        <AuthRouteSurface>
          <Outlet />
        </AuthRouteSurface>
      </ShellRouteHeadingProvider>
    </AppShellFrame>
  );
}

export default function Root() {
  const navigation = useNavigation();
  return (
    <WorkbenchHeaderProvider>
      <WorkspaceScopeGuardProvider>
        <RootShell navigationPending={navigation.state === 'loading'} />
      </WorkspaceScopeGuardProvider>
    </WorkbenchHeaderProvider>
  );
}

function readRootRouteBootstrapSnapshot(
  registration: ReturnType<typeof useActiveRouteBootstrapRegistration>,
  locale: string
) {
  if (!registration) throw new RouteBootstrapActiveRegistrationMissingError({ locale });
  return getPublishedRouteBootstrapPresentation(registration);
}
