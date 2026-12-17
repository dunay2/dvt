/** Ask mounted editors before a user changes workspace outside the router. */
import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';

type CanLeave = () => boolean;
const ScopeGuards = createContext<Set<CanLeave> | null>(null);

export function WorkspaceScopeGuardProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [guards] = useState(() => new Set<CanLeave>());
  return <ScopeGuards.Provider value={guards}>{children}</ScopeGuards.Provider>;
}

export function useWorkspaceScopeGuard(canLeave: CanLeave): void {
  const guards = useContext(ScopeGuards);
  useLayoutEffect(() => {
    guards?.add(canLeave);
    return () => {
      guards?.delete(canLeave);
    };
  }, [guards, canLeave]);
}

export function useCanSwitchWorkspace(): CanLeave {
  const guards = useContext(ScopeGuards);
  return () => Array.from(guards ?? []).every((canLeave) => canLeave());
}
