/** Owned concern: gate protected product routes behind authenticated session profile resolution. */
import { createContext, useContext, useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';

import { completeBootstrapScreen, setBootstrapStepStatus } from './appBootstrapScreen';
import { createApiClient } from '../services/api/createApiClient';
import {
  classifyProtectedRouteSessionError,
  type AuthGateDeniedReason,
} from './protectedRouteSessionError';
export { classifyProtectedRouteSessionError } from './protectedRouteSessionError';
import type {
  CreateProjectResponse,
  EffectiveProjectWorkspaceContext,
} from '../services/projectOnboarding/projectOnboardingService';
import { activateProjectWorkspace } from '../services/projectOnboarding/activateProjectWorkspace';
import { resolveProtectedRouteSessionContext } from '../services/session/protectedRouteSessionContext';
import { SessionContextDiscardedError } from '../services/session/sessionContextPublication';
import ProjectOnboardingView from '../views/ProjectOnboardingView';
import { projectManagementLocation } from '../views/projects/projectManagementNavigation';
import styles from './AuthRouteGate.module.css';

type AuthGateState =
  | { kind: 'checking' | 'rechecking' | 'allowed'; routeKey: string }
  | { kind: 'denied'; routeKey: string; reason: AuthGateDeniedReason };

const sessionApiClient = createApiClient();
const routeAdmissionContext = createContext<boolean | undefined>(undefined);

export function AuthRouteSurface({
  children,
}: Readonly<{ children: React.ReactNode }>): JSX.Element {
  const admitted = useContext(routeAdmissionContext);
  return admitted === true ? (
    <>{children}</>
  ) : (
    <div className={styles.checking}>Checking session...</div>
  );
}

const runSections = new Set(['summary', 'result', 'provenance', 'diagnostics']);

function protectedRouteKey(location: Pick<Location, 'pathname' | 'search' | 'hash'>): string {
  const query = new URLSearchParams(location.search);
  if (location.pathname === '/projects') {
    for (const key of ['section', 'tenant', 'project']) query.delete(key);
  } else if (
    /^\/runs\/[^/]+$/u.test(location.pathname) &&
    runSections.has(query.get('tab') ?? '')
  ) {
    // These sections render the same authorized snapshot. Keep the Run ID and scope in the key.
    query.delete('tab');
  } else {
    return location.pathname + location.search + location.hash;
  }
  const remainder = query.toString();
  return location.pathname + (remainder ? '?' + remainder : '') + location.hash;
}

function useRouteAdmission(routeKey: string) {
  const [state, setState] = useState<AuthGateState>({ kind: 'checking', routeKey });

  useEffect(() => {
    const lifetime = new AbortController();
    setState((previous) => ({
      kind:
        previous.kind === 'allowed' || previous.kind === 'rechecking' ? 'rechecking' : 'checking',
      routeKey,
    }));
    resolveProtectedRouteSessionContext(sessionApiClient, { signal: lifetime.signal })
      .then((publication) => {
        publication.assertCurrent();
        setState({ kind: 'allowed', routeKey });
      })
      .catch((error: unknown) => {
        if (lifetime.signal.aborted || error instanceof SessionContextDiscardedError) {
          return;
        }

        setState({ kind: 'denied', routeKey, reason: classifyProtectedRouteSessionError(error) });
      });

    return () => {
      lifetime.abort();
    };
  }, [routeKey]);

  return { state, setState };
}

function useOnboardingBootstrapStatus(state: AuthGateState): void {
  useEffect(() => {
    if (state.kind !== 'denied' || state.reason !== 'workspace_context_not_granted') {
      return;
    }

    setBootstrapStepStatus({
      step: 'capabilities',
      status: 'degraded',
      detail: 'Runtime capabilities resume after project context is ready.',
    });
    setBootstrapStepStatus({
      step: 'health',
      status: 'degraded',
      detail: 'Platform health checks resume after project context is ready.',
    });
    setBootstrapStepStatus({
      step: 'route',
      status: 'complete',
      detail: 'Project onboarding is ready.',
    });
    completeBootstrapScreen();
  }, [state]);
}

function waitingForAdmission(state: AuthGateState, routeKey: string): boolean {
  if (state.kind === 'denied') return state.routeKey !== routeKey;
  return state.kind === 'checking';
}

export default function AuthRouteGate({
  children,
}: Readonly<{ children: React.ReactNode }>): JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();
  const routeKey = protectedRouteKey(location);
  const { state, setState } = useRouteAdmission(routeKey);
  useOnboardingBootstrapStatus(state);

  async function handleProjectCreated(
    response: CreateProjectResponse,
    signal: AbortSignal
  ): Promise<void> {
    await handleProjectSelected(response.defaultWorkspace, signal);
    void navigate(projectManagementLocation(response.defaultWorkspace), { replace: true });
  }

  async function handleProjectSelected(
    selection: EffectiveProjectWorkspaceContext,
    signal: AbortSignal
  ): Promise<void> {
    const publication = await activateProjectWorkspace(selection, {
      apiClient: sessionApiClient,
      signal,
    });
    publication.assertCurrent();
    setState({ kind: 'allowed', routeKey });
  }

  if (waitingForAdmission(state, routeKey)) {
    return (
      <div className={`${styles.checking} ${styles.initialChecking}`}>Checking session...</div>
    );
  }

  if (state.kind === 'denied') {
    if (state.reason === 'workspace_context_not_granted') {
      return (
        <ProjectOnboardingView
          onProjectCreated={handleProjectCreated}
          onProjectSelected={handleProjectSelected}
        />
      );
    }

    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    return (
      <Navigate
        to={`/login?returnTo=${encodeURIComponent(returnTo)}`}
        replace
        state={{ reason: state.reason }}
      />
    );
  }

  // A changed URL is closed during render, before its revalidation effect starts.
  return (
    <routeAdmissionContext.Provider value={state.kind === 'allowed' && state.routeKey === routeKey}>
      {children}
    </routeAdmissionContext.Provider>
  );
}
