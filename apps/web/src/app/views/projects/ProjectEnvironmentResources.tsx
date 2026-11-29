/** Present verified metadata for the active project environment. */
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import { useWarehouseConnectionsQuery } from '../../queries/warehouseConnectionQueries';
import { useWorkspaceFileTreeQuery } from '../../queries/workspaceQueries';
import { useWarehouseSourceImportPort } from '../../services/AppServicesContext';
import { canvasCodeRouteEntryState } from '../canvas/CanvasCodeRouteEntry';
import { discoverProjectConfiguration } from '../code/workspaceDbtProjectConfiguration';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

export type ProjectSection = 'general' | 'environments' | 'repository' | 'connections';

function ProjectRepository({ copy }: Readonly<{ copy: ProjectManagementCopy }>): JSX.Element {
  const files = useWorkspaceFileTreeQuery();
  const configuration = discoverProjectConfiguration(files, undefined, true);
  return (
    <div className={styles.resource}>
      {files.isPending && <p role="status">{copy.loadingRepository}</p>}
      {files.isError && <p role="alert">{copy.unavailableRepository}</p>}
      {files.isSuccess && (
        <p>
          {configuration.path ??
            (configuration.count > 1 ? copy.ambiguousConfiguration : copy.noConfiguration)}
        </p>
      )}
      <Button asChild variant="outline">
        <Link to="/canvas" state={canvasCodeRouteEntryState}>
          {copy.code}
        </Link>
      </Button>
    </div>
  );
}

function ProjectConnections({
  copy,
  expand,
}: Readonly<{ copy: ProjectManagementCopy; expand: boolean }>): JSX.Element {
  const port = useWarehouseSourceImportPort();
  const connections = useWarehouseConnectionsQuery(port);
  if (connections.isError) {
    return (
      <div className={styles.resource}>
        <p role="alert">{copy.unavailableConnections}</p>
        <Button variant="outline" onClick={() => void connections.refetch()}>
          {copy.retry}
        </Button>
      </div>
    );
  }
  if (connections.isPending) return <p role="status">{copy.loadingConnections}</p>;
  const rows = connections.data;
  return (
    <div className={styles.resource}>
      {rows.length === 0 ? (
        <p data-slot="projects-empty-connections">{copy.missingConnections}</p>
      ) : (
        <>
          <p>
            {copy.availableConnections} ({rows.length})
          </p>
          {expand && (
            <ul className={styles.connectionList}>
              {rows.map((connection) => (
                <li key={connection.id}>{connection.name}</li>
              ))}
            </ul>
          )}
        </>
      )}
      {(expand || rows.length === 0) && (
        <Button asChild variant="outline">
          <Link to="/canvas">{copy.manageConnections}</Link>
        </Button>
      )}
    </div>
  );
}

export function ProjectEnvironmentResources({
  section,
  copy,
  active,
}: Readonly<{
  section: ProjectSection;
  copy: ProjectManagementCopy;
  active: boolean;
}>): JSX.Element | null {
  if (section === 'environments') return null;
  if (!active) return <p className={styles.muted}>{copy.scopeNotice}</p>;
  if (section === 'repository') return <ProjectRepository copy={copy} />;
  return <ProjectConnections copy={copy} expand={section === 'connections'} />;
}
