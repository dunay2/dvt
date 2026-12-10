import { toast } from 'sonner';

import type { SessionContextPort } from '../../ports/sessionContext';
import type {
  ShellCanvasOperation,
  ShellFeedbackEntry,
  ShellFeedbackHistory,
  ShellFeedbackPort,
} from '../../ports/shellFeedback';
import {
  readShellCanvasOperations,
  SHELL_FEEDBACK_HISTORY_LIMIT,
  storeShellCanvasOperations,
} from './shellCanvasOperationStorage';

type WorkspaceContext = Pick<
  SessionContextPort,
  'getWorkspaceScopeSnapshot' | 'subscribeWorkspaceScope'
>;
const EMPTY_HISTORY: readonly ShellFeedbackEntry[] = [];

type FeedbackPrincipal = Readonly<{
  current(): string | null;
  subscribe(listener: () => void): () => void;
}>;

export function createToastShellFeedbackPort(): ShellFeedbackPort {
  return {
    success: (message) => {
      toast.success(message);
    },
    error: (message) => {
      toast.error(message);
    },
  };
}

function feedbackScopeKey(context: WorkspaceContext, principalId: string | null): string | null {
  try {
    const { tenantId, projectId, environmentId } = context.getWorkspaceScopeSnapshot();
    return JSON.stringify([tenantId, projectId, environmentId, principalId]);
  } catch {
    return null;
  }
}

export function createShellFeedbackChannel(
  context: WorkspaceContext,
  output: ShellFeedbackPort = createToastShellFeedbackPort(),
  principal?: FeedbackPrincipal
): { feedback: ShellFeedbackPort; history: ShellFeedbackHistory } {
  const entries = readShellCanvasOperations();
  const listeners = new Set<() => void>();
  let sequence = Math.max(
    0,
    ...[...entries.values()].flatMap((history) => history.map(({ id }) => id))
  );
  const notify = (): void => listeners.forEach((listener) => listener());
  const history: ShellFeedbackHistory = {
    getSnapshot: () =>
      entries.get(feedbackScopeKey(context, principal?.current() ?? null) ?? '') ?? EMPTY_HISTORY,
    subscribe: (listener) => {
      listeners.add(listener);
      const unsubscribeScope = context.subscribeWorkspaceScope(listener);
      const unsubscribePrincipal = principal?.subscribe(listener);
      return () => {
        listeners.delete(listener);
        unsubscribeScope();
        unsubscribePrincipal?.();
      };
    },
    clear: () => {
      entries.clear();
      storeShellCanvasOperations(entries);
      notify();
    },
  };

  function publish(
    severity: ShellFeedbackEntry['severity'],
    message: string,
    operation?: ShellCanvasOperation
  ): void {
    const principalId = principal?.current() ?? null;
    const scope = feedbackScopeKey(context, principalId);
    if (scope != null && message.trim() !== '') {
      const attributed =
        operation == null || principalId == null ? undefined : { ...operation, principalId };
      const entry = {
        id: ++sequence,
        severity,
        message,
        recordedAt: new Date().toISOString(),
        operation: attributed,
      };
      entries.set(
        scope,
        [entry, ...(entries.get(scope) ?? EMPTY_HISTORY)].slice(0, SHELL_FEEDBACK_HISTORY_LIMIT)
      );
      if (attributed != null) storeShellCanvasOperations(entries);
      notify();
    }
    output[severity](message);
  }

  return {
    feedback: {
      success: (message, operation) => publish('success', message, operation),
      error: (message, operation) => publish('error', message, operation),
    },
    history,
  };
}
