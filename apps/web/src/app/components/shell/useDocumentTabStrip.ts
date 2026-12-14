/** Reveal the current document inside its own group without scrolling adjacent editors. */
import { useLayoutEffect, useRef } from 'react';

function revealCurrentTab(strip: HTMLElement): void {
  const tab = strip.querySelector<HTMLElement>('[data-active="true"]');
  if (!tab) return;
  const frame = strip.getBoundingClientRect();
  const item = tab.getBoundingClientRect();
  const offset =
    item.left < frame.left ? item.left - frame.left : Math.max(0, item.right - frame.right);
  if (offset !== 0) strip.scrollLeft += offset;
}

export function useDocumentTabStrip(
  active: string | null,
  count: number,
  foreground: boolean,
  host?: HTMLElement | null
) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = ref.current;
    if (!strip) return;
    const reveal = () => revealCurrentTab(strip);
    reveal();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(reveal);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [active, count, foreground, host]);
  return ref;
}
