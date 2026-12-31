/** Owned concern: centralize scoped workspace file-history HTTP endpoints. */
import type { WorkspaceFileVersionScope } from '../../ports/workspace';

export const WORKSPACE_FILE_HISTORY_ENDPOINT = '/workspace/file-history';

function queryForScope({
  tenantId,
  projectId,
  environmentId,
}: WorkspaceFileVersionScope): URLSearchParams {
  return new URLSearchParams({ tenantId, projectId, environmentId });
}
export function buildDbtProjectStatusEndpoint(
  path: string,
  scope: WorkspaceFileVersionScope
): string {
  const query = queryForScope(scope);
  query.set('path', path);
  return '/workspace/dbt-project-git/status?' + query.toString();
}
export function buildWorkspaceFileHistoryEndpoint(
  path: string,
  scope: WorkspaceFileVersionScope,
  selection: Readonly<{ before?: string; revision?: string }> = {}
): string {
  const query = queryForScope(scope);
  if (scope.dbtProjectRoot !== undefined) query.set('dbtProjectRoot', scope.dbtProjectRoot);
  if (selection.before) query.set('before', selection.before);
  const suffix = selection.revision ? `/${encodeURIComponent(selection.revision)}` : '';
  return `${WORKSPACE_FILE_HISTORY_ENDPOINT}/${encodeURIComponent(path)}${suffix}?${query.toString()}`;
}
