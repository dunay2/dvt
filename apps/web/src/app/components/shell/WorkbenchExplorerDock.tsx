/** The shell owns placement. Preserve one live catalogue when changing comparison geometry. */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './WorkbenchDocuments.module.css';

export function WorkbenchExplorerDock({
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
