/** Keep catalogue state across panel switches. Standalone explorers have no switcher. */
import { createContext, useContext, type ReactNode } from 'react';
import styles from './WorkbenchExplorer.module.css';

type Catalogue = Readonly<{
  connections: 'inline' | 'panel' | 'hidden';
  readConnections: boolean;
  showConnections?: () => void;
}>;

export const ExplorerCatalogue = createContext<Catalogue>({
  connections: 'inline',
  readConnections: true,
});

export function useExplorerCatalogue(): Catalogue {
  return useContext(ExplorerCatalogue);
}

export function ExplorerResources({
  children,
  panel = 'project',
}: Readonly<{ children: ReactNode; panel?: 'project' | 'data' }>) {
  const { connections } = useExplorerCatalogue();
  const hidden = panel === 'data' ? connections === 'hidden' : connections === 'panel';
  return (
    <div hidden={hidden} className={styles.group}>
      {children}
    </div>
  );
}
