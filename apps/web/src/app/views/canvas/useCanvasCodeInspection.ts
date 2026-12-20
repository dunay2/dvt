/** Own the lifetime of a single Code → Flow inspection within its workbench. */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  CodeDependencyNavigationPort,
  CodeDependencySubject,
} from '../code/CodeDependencyNavigation';
import type { CanvasExplorerProjectWorkspace } from './explorer/CanvasExplorer.types';
import {
  currentCodeOpener,
  useCodeInspectionReturn,
  type CodeInspectionWorkspace,
} from './useCodeInspectionReturn';
import { inspectDbtDependencies, type DbtDependencyInspection } from './dbtDependencyInspection';

type Origin = Readonly<{
  owner: string;
  graph?: DbtDependencyInspection;
  opener: HTMLElement | null;
}>;

function useInspectionPort(
  owner: string,
  onCanvas: CanvasExplorerProjectWorkspace['onCanvas'] | undefined
) {
  const [origin, setOrigin] = useState<Origin>();
  const source = useRef<CodeDependencySubject>();
  const dismiss = useCallback(() => setOrigin(undefined), []);
  const port = useMemo<CodeDependencyNavigationPort>(
    () => ({
      connect(subject) {
        source.current = subject;
        return () => {
          if (source.current !== subject) return;
          source.current = undefined;
          setOrigin((current) => (current?.graph ? { ...current, graph: undefined } : current));
        };
      },
      inspect(reference) {
        if (!onCanvas) return;
        const graph = source.current && inspectDbtDependencies(source.current, reference);
        setOrigin({ owner, graph, opener: currentCodeOpener() });
        onCanvas();
      },
    }),
    [owner, onCanvas]
  );
  return { origin, port, dismiss };
}

function currentOrigin(owner: string, suspended: boolean, origin?: Origin) {
  if (suspended) return;
  return origin?.owner === owner ? origin : undefined;
}

export function useCanvasCodeInspection(
  owner: string,
  files: CodeInspectionWorkspace | undefined,
  suspended: boolean
) {
  const { port, origin, dismiss } = useInspectionPort(owner, files?.onCanvas);
  const current = currentOrigin(owner, suspended, origin);
  const visible = files?.active === false ? current : undefined;
  const open = useCodeInspectionReturn(current, files);
  useLayoutEffect(() => {
    if (origin && !visible) dismiss();
  }, [visible, origin, dismiss]);
  return {
    port,
    active: !!visible,
    view: visible ? { graph: visible.graph, open, dismiss } : undefined,
  };
}
