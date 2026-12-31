/** Keep catalogue state across panel switches. Standalone explorers have no switcher. */
import { createContext, useContext, type ReactNode } from 'react';
import styles from './WorkbenchExplorer.module.css';

type Catalogue = Readonly<{
  connections: 'inline' | 'panel' | 'hidden';
  readConnections: boolean;
}>;

export const ExplorerCatalogue = createContext<Catalogue>({
  connections: 'inline',
  readConnections: true,
});

export function useExplorerCatalogue(): Catalogue {
  return useContext(ExplorerCatalogue);
}

export function ExplorerResources({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div hidden={useExplorerCatalogue().connections === 'panel'} className={styles.group}>
      {children}
    </div>
  );
}
