import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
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

export function useWorkbenchLayout(storageKey: string | null) {
  const host = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  const [layout, setLayout] = useState(() => readWorkbenchLayout(storageKey));
  useLayoutEffect(() => {
    const node = host.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const measure = () => setWide(node.clientWidth >= 900);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useRememberLayout(storageKey, layout);
  const canSplit = wide && storageKey !== null;
  const split = canSplit && layout.split;
  function resize([left]: number[]): void {
    if (!split || left == null) return;
    setLayout((current) => (current.left === left ? current : { ...current, left }));
  }
  return {
    host,
    canSplit,
    split,
    left: layout.left,
    resize,
    toggle: () => setLayout((current) => ({ ...current, split: !current.split })),
  };
}
