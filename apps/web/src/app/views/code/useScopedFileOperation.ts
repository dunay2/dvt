/** Serialize one file operation and discard results when its workspace changes. */
import { useLayoutEffect, useRef, useState } from 'react';
import { useSessionContext } from '../../services/AppServicesContext';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { resolveCodeFileCreationFailure } from './codeWorkbenchErrorModel';
export function useScopedFileOperation<Message extends string>(scope: WorkspaceScope) {
  const session = useSessionContext();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | 'conflict' | 'forbidden' | 'unavailable'>();
  const pending = useRef(false);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const current = () => mounted.current && session.getWorkspaceScopeSnapshot() === scope;
  async function perform(action: () => Promise<void>) {
    if (pending.current || !current()) return;
    pending.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      await action();
    } catch (error) {
      if (current()) setMessage(resolveCodeFileCreationFailure(error));
    } finally {
      pending.current = false;
      if (current()) setBusy(false);
    }
  }
  return { perform, current, busy, message, setMessage };
}
