/** Owned concern: gate protected product routes behind authenticated session profile resolution. */
import { createContext, useContext, useEffect, useState } from 'react';
import {
  Navigate,
  useLoaderData,
  useLocation,
  useNavigate,
  type LoaderFunctionArgs,
  type ShouldRevalidateFunctionArgs,
} from 'react-router';
import { useApplicationLanguageStore } from '../stores/applicationLanguageStore';
import { protectedRouteKey } from './protectedRouteKey';
import { resolveAppBootstrapCopy } from './appBootstrapCopy';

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
import {
  interruptedWorkspace,
  resolveProtectedRouteSessionContext,
} from '../services/session/protectedRouteSessionContext';
import { SessionContextDiscardedError } from '../services/session/sessionContextPublication';
import ProjectOnboardingView from '../views/ProjectOnboardingView';
import { projectManagementLocation } from '../views/projects/projectManagementNavigation';
import styles from './AuthRouteGate.module.css';

type AuthGateState = { routeKey: string; decision: Decision | null } & (
  { kind: 'checking' | 'rechecking' } | Decision
);

const sessionApiClient = createApiClient();
const routeAdmissionContext = createContext<boolean | undefined>(undefined);

export function SessionChecking(): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  return (
    <div role="status" className={styles.checking}>
      {resolveAppBootstrapCopy(language).sessionChecking}
    </div>
  );
}

export function AuthRouteSurface({
  children,
}: Readonly<{ children: React.ReactNode }>): JSX.Element {
  const admitted = useContext(routeAdmissionContext);
  return admitted === true ? <>{children}</> : <SessionChecking />;
}

type Decision = { kind: 'allowed' } | { kind: 'denied'; reason: AuthGateDeniedReason };

async function checkSession(signal: AbortSignal, ready?: Promise<void>): Promise<Decision | null> {
  try {
    const publication = await resolveProtectedRouteSessionContext(sessionApiClient, {
      signal,
      ready,
    });
    publication.assertCurrent();
    return { kind: 'allowed' };
  } catch (error) {
    if (signal.aborted || error instanceof SessionContextDiscardedError) return null;
    return { kind: 'denied', reason: classifyProtectedRouteSessionError(error) };
  }
}

export function protectedNavigation(prepare: (url: URL) => Promise<void> | undefined) {
  // The first entry belongs to bootstrap. Later transitions wait inside the router,
  // before the committed location and the outgoing view's header contributions change.
  let initial = true;
  return {
    loader({ request }: LoaderFunctionArgs) {
      if (initial) {
        initial = false;
        return null;
      }
      return checkSession(request.signal, prepare(new URL(request.url)));
    },
    shouldRevalidate({ currentUrl, nextUrl }: ShouldRevalidateFunctionArgs) {
      return (
        interruptedWorkspace() != null ||
        protectedRouteKey(currentUrl) !== protectedRouteKey(nextUrl)
      );
    },
  };
}

function admissionForNavigation(
  state: AuthGateState,
  routeKey: string,
  decision: Decision | null
): AuthGateState {
  if (decision && decision !== state.decision) return { ...decision, routeKey, decision };
  const kind = state.kind === 'allowed' ? 'rechecking' : 'checking';
  return { kind, routeKey, decision };
}

function useRouteAdmission(routeKey: string, decision: Decision | null) {
  const [state, setState] = useState<AuthGateState>({ kind: 'checking', routeKey, decision: null });

  // Router requests omit fragments. A new identity without a new loader result
  // (e.g. a hash-only navigation) must still close synchronously and recheck.
  if (state.decision !== decision || state.routeKey !== routeKey) {
    setState(admissionForNavigation(state, routeKey, decision));
  }

  const pending = state.kind === 'checking' || state.kind === 'rechecking';
  useEffect(() => {
    if (!pending) return;
    const lifetime = new AbortController();
    void checkSession(lifetime.signal).then((result) => {
      if (result && !lifetime.signal.aborted) setState({ ...result, routeKey, decision });
    });
    return () => lifetime.abort();
  }, [routeKey, decision, pending]);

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

export function RoutedAuthGate({ children }: Readonly<{ children: React.ReactNode }>): JSX.Element {
  const decision = useLoaderData<ReturnType<typeof protectedNavigation>['loader']>();
  return <AuthRouteGate decision={decision}>{children}</AuthRouteGate>;
}

export default function AuthRouteGate({
  children,
  decision = null,
}: Readonly<{ children: React.ReactNode; decision?: Decision | null }>): JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();
  const routeKey = protectedRouteKey(location);
  const { state, setState } = useRouteAdmission(routeKey, decision);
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
    setState({ kind: 'allowed', routeKey, decision });
  }

  if (waitingForAdmission(state, routeKey)) {
    return (
      <div className={styles.initialChecking}>
        <SessionChecking />
      </div>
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
