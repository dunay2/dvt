/** Keep the lineage overlay inside one model, including split workspaces. */
import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';

const empty: ReadonlySet<string> = new Set();
const Targets = createContext(empty);
const Publish = createContext<((targets: ReadonlySet<string>) => void) | null>(null);

export function ModelLineageHighlight({ children }: Readonly<{ children: ReactNode }>) {
  const [targets, setTargets] = useState(empty);
  return (
    <Publish.Provider value={setTargets}>
      <Targets.Provider value={targets}>{children}</Targets.Provider>
    </Publish.Provider>
  );
}

export function useHighlightedOrigins(
  origins: readonly Readonly<{ relationId: string }>[],
  active: boolean
) {
  const publish = useContext(Publish);
  useLayoutEffect(() => {
    if (!active || !publish || !origins.length) return;
    publish(new Set(origins.map((origin) => origin.relationId)));
    return () => publish(empty);
  }, [active, publish, origins]);
}

export function useInputHighlight(id: string | null) {
  const targets = useContext(Targets);
  return id != null && targets.has(id);
}
