/** Owned concern: build scoped current-definition links from retained run model identities. */
import { canInspectRunResult, runDiagnosticsHref, runResultsHref } from './runDetailNavigation';
import type { RunSnapshot } from '../../ports/runs';
import {
  isCanvasInspectorScopeCurrent,
  type CanvasInspectorWorkspaceScope,
} from '../../stores/canvasInspectorTarget';
import { buildDbtProjectFileCanvasPath } from '../canvas/canvasRouteAuthority';

function availableModelIds(modelIds: readonly string[], search?: URLSearchParams) {
  const ids = new Set(modelIds);
  if (search?.get('unavailable') === '1') {
    const rejected = search.get('model');
    if (rejected) ids.delete(rejected);
    else if (ids.size === 1) ids.clear();
  }
  return [...ids];
}

export function projectRunModelLinks(
  snapshot: RunSnapshot,
  scope: CanvasInspectorWorkspaceScope,
  search?: URLSearchParams
) {
  const { tenantId, projectId, environment, modelSelection } = snapshot;
  if (!tenantId) return [];
  if (!projectId) return [];
  if (!environment) return [];
  if (!modelSelection) return [];
  if (!isCanvasInspectorScopeCurrent({ tenantId, projectId, environmentId: environment }, scope))
    return [];
  const { binding, modelIds } = modelSelection;
  const base =
    binding.authority.kind === 'dbt-project-files'
      ? buildDbtProjectFileCanvasPath(binding)
      : '/canvas';
  const params = new URLSearchParams(base.split('?')[1]);
  params.set('canvasId', binding.canvasId);
  params.set('tenant', tenantId);
  params.set('project', projectId);
  params.set('environment', environment);
  params.set('fromRun', snapshot.runId);
  return availableModelIds(modelIds, search).map((modelId) => {
    params.set('model', modelId);
    return { modelId, href: '/canvas?' + params.toString() };
  });
}

/** A route is only a request. Cross-check the recorded binding and current scope. */
export function resolveModelOrigin(
  snapshot: RunSnapshot,
  scope: CanvasInspectorWorkspaceScope,
  params: URLSearchParams
) {
  const { status, runId } = snapshot;
  if (!canInspectRunResult(status, snapshot.publications) && status !== 'failed') return null;
  const link = projectRunModelLinks(snapshot, scope).find(
    (entry) => entry.modelId === params.get('model')
  );
  if (!link) return null;
  const recorded = new URLSearchParams(link.href.split('?')[1]);
  const matches = Array.from(recorded).every(([key, value]) => params.get(key) === value);
  if (!matches) return null;
  return status === 'failed' ? runDiagnosticsHref(runId) : runResultsHref(runId);
}
