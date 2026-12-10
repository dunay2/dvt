/** Owned concern: render the unauthenticated login posture for protected route gating. */
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import {
  canRecoverLocalApiBearerSession,
  recoverLocalApiBearerSession,
} from '../services/api/apiAuthConfig';
import { useShellFeedbackHistory } from '../services/AppServicesContext';
import { DEFAULT_USER_PERMISSIONS, useAuthorizationStore } from '../stores/authorizationStore';

function loginFailureMessage(state: unknown): string | null {
  if (state == null || typeof state !== 'object') return null;
  if (!('reason' in state)) return null;
  switch (state.reason) {
    case 'session_check_failed':
    case 'transport_error':
      return 'Session check failed. Retry the protected route.';
    case 'runtime_unavailable':
      return 'Protected runtime session route is unavailable. Verify OIDC/API runtime posture.';
    default:
      return null;
  }
}

export default function LoginView(): JSX.Element {
  const feedbackHistory = useShellFeedbackHistory();
  useEffect(() => {
    useAuthorizationStore.getState().setUserPermissions(DEFAULT_USER_PERMISSIONS, null);
    feedbackHistory?.clear();
  }, [feedbackHistory]);
  const location = useLocation();
  const navigate = useNavigate();
  const returnTo = new URLSearchParams(location.search).get('returnTo') ?? '/';
  const canStartLocalSession = canRecoverLocalApiBearerSession();
  const [localSessionState, setLocalSessionState] = useState<'idle' | 'pending' | 'failed'>('idle');
  const failureMessage = loginFailureMessage(location.state);

  async function handleStartLocalSession(): Promise<void> {
    setLocalSessionState('pending');
    const recovered = await recoverLocalApiBearerSession();

    if (!recovered) {
      setLocalSessionState('failed');
      return;
    }

    void navigate(returnTo, { replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
      <section className="w-full max-w-md rounded-lg border border-slate-800 bg-slate-900 p-6">
        <h1 className="text-lg font-semibold">Login required</h1>
        <p className="mt-2 text-sm text-slate-300">
          This route requires an authenticated API bearer session.
        </p>
        {failureMessage !== null ? (
          <p className="mt-3 text-xs text-amber-300">{failureMessage}</p>
        ) : null}
        {canStartLocalSession ? (
          <div className="mt-4">
            <button
              type="button"
              className="inline-flex rounded-md border border-sky-500 bg-sky-500/10 px-3 py-2 text-sm font-medium text-sky-100 hover:bg-sky-500/20 disabled:cursor-wait disabled:opacity-70"
              disabled={localSessionState === 'pending'}
              onClick={() => {
                void handleStartLocalSession();
              }}
            >
              {localSessionState === 'pending'
                ? 'Starting local dev session...'
                : 'Start local dev session'}
            </button>
            {localSessionState === 'failed' ? (
              <p className="mt-3 text-xs text-amber-300">
                Local session recovery did not return a usable bearer token. Verify the dev stack
                auth endpoint.
              </p>
            ) : null}
          </div>
        ) : (
          <p className="mt-4 text-xs text-slate-400">
            Local dev session recovery is not configured. Start the coordinated dev stack or set
            VITE_API_BEARER_TOKEN_REFRESH_URL.
          </p>
        )}
        <div className={canStartLocalSession ? 'mt-3' : 'mt-4'}>
          <Link
            to={returnTo}
            className="inline-flex rounded-md border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
          >
            Retry protected route
          </Link>
        </div>
      </section>
    </main>
  );
}
