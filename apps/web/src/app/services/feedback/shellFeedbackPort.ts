import { toast } from 'sonner';

import type { SessionContextPort } from '../../ports/sessionContext';
import type {
  ShellFeedbackEntry,
  ShellFeedbackHistory,
  ShellFeedbackPort,
} from '../../ports/shellFeedback';

type WorkspaceContext = Pick<
  SessionContextPort,
  'getWorkspaceScopeSnapshot' | 'subscribeWorkspaceScope'
>;
const EMPTY_HISTORY: readonly ShellFeedbackEntry[] = [];
const HISTORY_LIMIT = 100;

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

function feedbackScopeKey(context: WorkspaceContext): string | null {
  try {
    const { tenantId, projectId, environmentId } = context.getWorkspaceScopeSnapshot();
    return JSON.stringify([tenantId, projectId, environmentId]);
  } catch {
    return null;
  }
}

export function createShellFeedbackChannel(
  context: WorkspaceContext,
  output: ShellFeedbackPort = createToastShellFeedbackPort()
): { feedback: ShellFeedbackPort; history: ShellFeedbackHistory } {
  const entries = new Map<string, readonly ShellFeedbackEntry[]>();
  const listeners = new Set<() => void>();
  let sequence = 0;
  const notify = (): void => listeners.forEach((listener) => listener());
  const history: ShellFeedbackHistory = {
    getSnapshot: () => entries.get(feedbackScopeKey(context) ?? '') ?? EMPTY_HISTORY,
    subscribe: (listener) => {
      listeners.add(listener);
      const unsubscribeScope = context.subscribeWorkspaceScope(listener);
      return () => {
        listeners.delete(listener);
        unsubscribeScope();
      };
    },
    clear: () => {
      entries.clear();
      notify();
    },
  };

  function publish(severity: ShellFeedbackEntry['severity'], message: string): void {
    const scope = feedbackScopeKey(context);
    if (scope != null && message.trim() !== '') {
      const entry = { id: ++sequence, severity, message, recordedAt: new Date().toISOString() };
      entries.set(scope, [entry, ...(entries.get(scope) ?? EMPTY_HISTORY)].slice(0, HISTORY_LIMIT));
      notify();
    }
    output[severity](message);
  }

  return {
    feedback: {
      success: (message) => publish('success', message),
      error: (message) => publish('error', message),
    },
    history,
  };
}
