/** Present the active project environment’s connection catalog and its authorized commands. */
import { Button } from '../../components/ui/button';
import { Link, useLocation, useNavigate } from 'react-router';
import { WarehouseConnectionControls } from '../../components/sourceImportWizard/WarehouseConnectionControls';
import { useWarehouseConnectionEditor } from '../../components/sourceImportWizard/useWarehouseConnectionEditor';
import { useWarehouseConnectionsQuery } from '../../queries/warehouseConnectionQueries';
import { useSessionContext, useWarehouseSourceImportPort } from '../../services/AppServicesContext';
import { classifyHttpError } from '../../services/api/classifyHttpError';
import type { WorkspaceScopeIdentity } from '../../ports/workspaceScopeSelection';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { getSqlWorksheetScopeKey } from '../sql/sqlWorksheet.types';
import {
  isSqlConnectionRequest,
  selectConnectionForSqlDraft,
} from '../sql/sqlWorksheetConnectionJourney';
import { projectManagementLocation } from './projectManagementNavigation';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

const manageConnections = {
  entry: { intent: 'manage-connections' },
  sourceImportOptions: [],
  open: true,
} as const;
const addConnection = { intent: 'manage-connections', createOnOpen: true } as const;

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

function ConnectionSummary({ copy, scope }: CopyProps & { scope: WorkspaceScopeIdentity }) {
  const query = useWarehouseConnectionsQuery(useWarehouseSourceImportPort());
  if (query.isError) return <ConnectionCatalogError copy={copy} query={query} />;
  if (query.isPending) return <p role="status">{copy.loadingConnections}</p>;
  const hasConnections = query.data.length > 0;
  return (
    <div
      className={styles.resource}
      data-slot={hasConnections ? undefined : 'projects-empty-connections'}
    >
      {!hasConnections && <p>{copy.missingConnections}</p>}
      <Button size="sm" className={styles.primaryAction} asChild>
        {hasConnections ? (
          <Link to="/sql">{copy.openSql}</Link>
        ) : (
          <Link to={projectManagementLocation(scope, 'connections')}>{copy.connectData}</Link>
        )}
      </Button>
    </div>
  );
}

function ConnectionEditor({ copy }: CopyProps) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const principalId = useAuthorizationStore((authorization) => authorization.principalId);
  const scopeKey = getSqlWorksheetScopeKey(useSessionContext().getWorkspaceScopeSnapshot());
  const fromSql = isSqlConnectionRequest(state, scopeKey);
  const { controller } = useWarehouseConnectionEditor({
    ...manageConnections,
    ...(fromSql && {
      entry: addConnection,
      onConnectionCreated: (connection) => {
        selectConnectionForSqlDraft(scopeKey, principalId, connection.id);
        void navigate('/sql', { replace: true });
      },
    }),
    warehouseSourceImport: useWarehouseSourceImportPort(),
  });
  if (controller.connectionsQuery.isError)
    return <ConnectionCatalogError copy={copy} query={controller.connectionsQuery} />;
  return (
    <WarehouseConnectionControls controller={controller} title={copy.environmentConnections} />
  );
}

export function ProjectConnections({
  copy,
  expand,
  scope,
}: CopyProps & { expand: boolean; scope: WorkspaceScopeIdentity }): JSX.Element {
  return expand ? (
    <ConnectionEditor copy={copy} />
  ) : (
    <ConnectionSummary copy={copy} scope={scope} />
  );
}
