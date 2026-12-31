/** Compose the project inventory with shared physical discovery. */
import { useNavigate } from 'react-router';
import { worksheetFlowHref } from '../canvas/worksheetFlowDestination';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useWarehouseCatalogue } from '../../queries/useWarehouseCatalogue';
import type { SqlWorksheetConnection } from './sqlWorksheet.types';
import { useSqlWorksheetProjectCatalogue } from './useSqlWorksheetProjectCatalogue';

export function useSqlWorksheetCatalogue(
  scope: WorkspaceScope,
  connection: SqlWorksheetConnection | null,
  open: boolean
) {
  const scopeKey = `${scope.tenantId}::${scope.projectId}::${scope.environmentId}`;
  const project = useSqlWorksheetProjectCatalogue(scopeKey);
  const warehouse = useWarehouseCatalogue(scope, connection, open);
  const navigate = useNavigate();
  const directFlows = project.flows.map(({ id, title }) => ({
    id,
    title,
    current: id === project.canvasId,
    disabled: false,
    open: () => void navigate(worksheetFlowHref(scope, id)),
  }));
  return { ...project, ...warehouse, directFlows };
}
