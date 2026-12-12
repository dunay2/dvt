/** Keep the same search, tree and connection instance in both catalogue views. */
import { createContext, useContext, type ReactNode } from 'react';
import styles from './WorkbenchExplorer.module.css';

export const ConnectionFocus = createContext(false);

export function useConnectionFocus(): boolean {
  return useContext(ConnectionFocus);
}

export function ExplorerResources({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div hidden={useConnectionFocus()} className={styles.group}>
      {children}
    </div>
  );
}
