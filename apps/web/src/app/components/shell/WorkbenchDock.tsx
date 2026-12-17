/** The shell owns placement. Keep one live editor or catalogue when changing its placement. */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './WorkbenchDocuments.module.css';

export function WorkbenchDock({
  destination,
  children,
}: Readonly<{ destination: HTMLDivElement | null; children: ReactNode }>) {
  const local = useRef<HTMLDivElement>(null);
  const [host] = useState(() => document.createElement('div'));
  useLayoutEffect(() => {
    host.className = styles.placement ?? '';
    (destination ?? local.current)?.append(host);
    return () => host.remove();
  }, [destination, host]);
  return (
    <div ref={local} className={styles.placement}>
      {createPortal(children, host)}
    </div>
  );
}
