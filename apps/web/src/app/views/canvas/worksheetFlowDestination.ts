/** Parse a unique, project-scoped worksheet destination before attempting any navigation. */
import type { WorkspaceScope } from '../../ports/sessionContext';

type Scope = Pick<WorkspaceScope, 'tenantId' | 'projectId' | 'environmentId'>;
export type WorksheetDestination = Readonly<{ canvasId: string; modelId: string | null }>;

export function worksheetFlowHref(scope: Scope, canvasId: string, modelId?: string): string {
  const params = new URLSearchParams({ fromWorksheet: '1' });
  if (modelId == null) params.set('open', 'flow');
  else params.set('model', modelId);
  params.set('canvasId', canvasId);
  params.set('tenant', scope.tenantId);
  params.set('project', scope.projectId);
  params.set('environment', scope.environmentId);
  return '/canvas?' + params.toString();
}

function uniqueValue(params: URLSearchParams, key: string): string | null {
  const values = params.getAll(key);
  if (values.length !== 1) return null;
  const value = values[0]!;
  return value.trim().length > 0 ? value : null;
}

function matchesScope(params: URLSearchParams, scope: Scope): boolean {
  return (
    uniqueValue(params, 'tenant') === scope.tenantId &&
    uniqueValue(params, 'project') === scope.projectId &&
    uniqueValue(params, 'environment') === scope.environmentId
  );
}

function isWorksheetLink(params: URLSearchParams): boolean {
  return (
    !params.has('fromRun') &&
    !params.has('authority') &&
    uniqueValue(params, 'fromWorksheet') === '1'
  );
}

export function readWorksheetDestination(
  params: URLSearchParams,
  scope: Scope
): WorksheetDestination | null {
  if (!isWorksheetLink(params) || !matchesScope(params, scope)) return null;
  const canvasId = uniqueValue(params, 'canvasId');
  if (!canvasId) return null;
  if (params.has('open')) {
    if (params.has('model') || uniqueValue(params, 'open') !== 'flow') return null;
    return { canvasId, modelId: null };
  }
  const modelId = uniqueValue(params, 'model');
  return modelId ? { canvasId, modelId } : null;
}
