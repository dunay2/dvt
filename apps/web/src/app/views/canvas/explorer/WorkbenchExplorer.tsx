/** Local panel selection never owns navigation, document state or a data query. */
import { useContext, useId, useMemo, type ReactNode } from 'react';
import { Boxes, Database, FolderGit2, History } from 'lucide-react';
import { ExplorerSession, useExplorerSelection } from '../../../components/shell/workbenchContext';
import { useAuthorizationStore } from '../../../stores/authorizationStore';
import type { CanvasExplorerCopy } from './CanvasExplorer.types';
import { ExplorerCatalogue } from './ExplorerResources';
import { ExplorerFiles, ExplorerRuns } from './WorkbenchExplorerReads';
import styles from './WorkbenchExplorer.module.css';

const panels = [
  { id: 'resourcesPanel', icon: Boxes },
  { id: 'connectionsPanel', icon: Database },
  { id: 'filesPanel', icon: FolderGit2 },
  { id: 'runsPanel', icon: History },
] as const;

type Props = Readonly<{ copy: CanvasExplorerCopy; visible: boolean; children: ReactNode }>;

export function WorkbenchExplorer(props: Props) {
  const principal = useAuthorizationStore((state) => state.principalId);
  const permissions = useAuthorizationStore((state) => state.userPermissions);
  const available = panels.filter(({ id }) => {
    if (id === 'runsPanel') return principal != null && permissions.canListRuns;
    if (id === 'filesPanel') return principal != null && permissions.canBrowseFiles;
    return true;
  });
  return (
    <ExplorerSelection
      key={JSON.stringify([principal, permissions.canListRuns, permissions.canBrowseFiles])}
      {...props}
      available={available}
    />
  );
}

function ExplorerSelection({
  copy,
  visible,
  children,
  available,
}: Props & Readonly<{ available: readonly (typeof panels)[number][] }>) {
  const local = useExplorerSelection();
  const { files, runs, selected, select } = useContext(ExplorerSession) ?? local;
  const panelId = useId();
  const current = available.some(({ id }) => id === selected) ? selected : 'resourcesPanel';
  const connections = current === 'connectionsPanel';
  const catalogue = current === 'resourcesPanel' || connections;
  const panel = useMemo(
    () => ({
      connections: connections ? ('panel' as const) : ('hidden' as const),
      readConnections: visible && connections,
      showConnections: () => select('connectionsPanel'),
    }),
    [connections, select, visible]
  );
  return (
    <>
      <div
        role="group"
        aria-label={copy.panels}
        className={styles.switcher}
        data-slot="workbench-explorers"
      >
        {available.map(({ id, icon: Icon }) => (
          <button
            key={id}
            type="button"
            data-explorer-panel={id}
            aria-controls={panelId}
            aria-pressed={current === id}
            title={copy[id]}
            aria-label={copy[id]}
            onClick={() => select(id)}
          >
            <Icon aria-hidden="true" />
          </button>
        ))}
      </div>
      <div id={panelId} className={styles.body} role="region" aria-label={copy[current]}>
        <div className={styles.group} hidden={!catalogue}>
          <ExplorerCatalogue.Provider value={panel}>{children}</ExplorerCatalogue.Provider>
        </div>
        {visible && current === 'filesPanel' && <ExplorerFiles copy={copy} search={files} />}
        {visible && current === 'runsPanel' && <ExplorerRuns copy={copy} search={runs} />}
      </div>
    </>
  );
}
