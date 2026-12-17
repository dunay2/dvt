import { useLocation } from 'react-router';
import { useUiLayoutStore } from '../../stores/uiLayoutStore';
import { useOperationalDrawerContributionStore } from './operationalDrawerContributionStore';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  minimumPane,
  readWorkbenchLayout,
  rememberWorkbenchLayout,
  type WorkbenchLayout,
} from './workbenchLayout';

function useRememberLayout(key: string | null, layout: WorkbenchLayout): void {
  const latest = useRef(layout);
  useEffect(() => {
    const flush = () => rememberWorkbenchLayout(key, latest.current);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [key]);
  useEffect(() => {
    latest.current = layout;
    const timer = setTimeout(() => rememberWorkbenchLayout(key, layout), 150);
    return () => clearTimeout(timer);
  }, [key, layout]);
}

function useComparisonDrawer(split: boolean) {
  useLayoutEffect(() => {
    if (!split) return;
    if (useOperationalDrawerContributionStore.getState().activeTab === 'sql') {
      useUiLayoutStore.getState().hideBottomDrawer();
    }
  }, [split]);
}

function useWorkbenchWidth(explorer: HTMLElement | null) {
  const host = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);

  useLayoutEffect(() => {
    const node = host.current;
    if (!node || !explorer) return;
    if (typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      setAvailable(node.clientWidth - explorer.offsetWidth - 2);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(explorer);
    return () => observer.disconnect();
  }, [explorer]);

  return { host, available };
}

const minimumEditorWidth = 360;

function paneMinimum(split: boolean, available: number): number {
  return split ? Math.max(minimumPane, (100 * minimumEditorWidth) / available) : minimumPane;
}

export function useWorkbenchLayout(storageKey: string | null, explorer: HTMLElement | null) {
  const { host, available } = useWorkbenchWidth(explorer);
  const [layout, setLayout] = useState(() => readWorkbenchLayout(storageKey));
  useSingleWorksheet(setLayout);
  useRememberLayout(storageKey, layout);
  const canSplit = available >= 2 * minimumEditorWidth && storageKey !== null;
  const split = canSplit && layout.split;
  const [side, setSide] = useState<HTMLDivElement | null>(null);
  const toggle = () => setLayout((current) => ({ ...current, split: !current.split }));
  useComparisonDrawer(split);

  function resize([left]: number[]): void {
    if (!split || left == null) return;
    setLayout((current) => (current.left === left ? current : { ...current, left }));
  }
  return {
    host,
    canSplit,
    minimum: paneMinimum(split, available),
    split,
    left: layout.left,
    resize,
    setSide,
    dock: canSplit ? { side: split ? side : null, toggle } : null,
    toggle,
  };
}

function useSingleWorksheet(setLayout: React.Dispatch<React.SetStateAction<WorkbenchLayout>>) {
  const location = useLocation();
  useLayoutEffect(() => {
    if (location.state?.singleWorksheet === true)
      setLayout((current) => (current.split ? { ...current, split: false } : current));
  }, [location.key]);
}
