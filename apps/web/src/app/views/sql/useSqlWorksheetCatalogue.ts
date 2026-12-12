/** Compose the project inventory with shared physical discovery. */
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
  return { ...project, ...warehouse };
}
