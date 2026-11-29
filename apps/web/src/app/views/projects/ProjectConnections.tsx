/** Present the active project environment’s connection catalog and its authorized commands. */
import { Button } from '../../components/ui/button';
import { WarehouseConnectionControls } from '../../components/sourceImportWizard/WarehouseConnectionControls';
import { useWarehouseConnectionEditor } from '../../components/sourceImportWizard/useWarehouseConnectionEditor';
import { useWarehouseConnectionsQuery } from '../../queries/warehouseConnectionQueries';
import { useWarehouseSourceImportPort } from '../../services/AppServicesContext';
import { classifyHttpError } from '../../services/api/classifyHttpError';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

const manageConnections = {
  entry: { intent: 'manage-connections' },
  sourceImportOptions: [],
  open: true,
} as const;

type CopyProps = Readonly<{ copy: ProjectManagementCopy }>;
type ConnectionsQuery = ReturnType<typeof useWarehouseConnectionsQuery>;

function ConnectionCatalogError({ copy, query }: CopyProps & { query: ConnectionsQuery }) {
  if (classifyHttpError(query.error) === 'access-denied')
    return <p role="alert">{copy.connectionAccessDenied}</p>;
  return (
    <div className={styles.resource}>
      <p role="alert">{copy.unavailableConnections}</p>
      <Button variant="outline" onClick={() => void query.refetch()}>
        {copy.retry}
      </Button>
    </div>
  );
}

function ConnectionSummary({ copy }: CopyProps) {
  const query = useWarehouseConnectionsQuery(useWarehouseSourceImportPort());
  if (query.isError) return <ConnectionCatalogError copy={copy} query={query} />;
  if (query.isPending) return <p role="status">{copy.loadingConnections}</p>;
  return query.data.length === 0 ? (
    <p data-slot="projects-empty-connections">{copy.missingConnections}</p>
  ) : (
    <p>
      {copy.availableConnections} ({query.data.length})
    </p>
  );
}

function ConnectionEditor({ copy }: CopyProps) {
  const { controller } = useWarehouseConnectionEditor({
    ...manageConnections,
    warehouseSourceImport: useWarehouseSourceImportPort(),
  });
  if (controller.connectionsQuery.isError)
    return <ConnectionCatalogError copy={copy} query={controller.connectionsQuery} />;
  return (
    <WarehouseConnectionControls controller={controller} title={copy.environmentConnections} />
  );
}

export function ProjectConnections({ copy, expand }: CopyProps & { expand: boolean }): JSX.Element {
  return expand ? <ConnectionEditor copy={copy} /> : <ConnectionSummary copy={copy} />;
}
