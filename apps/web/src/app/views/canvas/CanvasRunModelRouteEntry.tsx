/**
 * Owned concern: resolve a scoped model link after the destination Canvas loads.
 * Corner: URL identities must match the active workspace, Canvas and authoritative node.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useInRouterContext, useLocation, useNavigate, useSearchParams } from 'react-router';
import { WorksheetFlowEntry } from './WorksheetFlowEntry';
import type { WorksheetFlowContext } from './useWorksheetFlowEntry';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { RunModelReturn } from '../runs/RunModelReturn';
import { useSessionContext } from '../../services/AppServicesContext';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasInspectorCommand } from '../../stores/canvasInspectorTarget';
import type { CanvasRouteState } from './canvasDraftPresentationModel';
import {
  admitRunModelOnce,
  canAdmitRunModelTarget,
  readCanvasModelDestination,
  type RunModelAdmissionAttempt,
} from './canvasRunModelRouteAdmission';

const WAITING_FOR_CANVAS = new Set<CanvasRouteState>(['loading_backend', 'loading_graph']);

type Props = WorksheetFlowContext &
  Readonly<{
    activeModelId?: string | null | undefined;
    inspectedNodeId?: string | undefined;
    nodes: readonly CanonicalNode[];
    inspect: CanvasInspectorCommand;
  }>;
function ResolveRunModel({
  params,
  canvasId,
  state,
  nodes,
  modelIds,
  openModel,
  inspect,
}: Props & { params: URLSearchParams }) {
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot,
    session.getWorkspaceScopeSnapshot
  );
  const { key, state: origin } = useLocation();
  const navigate = useNavigate();
  const attempt = useRef<RunModelAdmissionAttempt>();
  useEffect(() => {
    if (WAITING_FOR_CANVAS.has(state)) return;
    const identity = readCanvasModelDestination(params);
    if (identity === null) return;
    const { modelId, file, fallback } = identity;
    const admissible = canAdmitRunModelTarget({
      params,
      canvasId,
      state,
      scope,
      nodes,
      modelId,
      file,
    });
    const unavailable = () => navigate(fallback, { replace: true, state: origin });
    let active = true;
    // Defer admission past StrictMode cleanup. Later effect instances observe the
    // same command promise rather than repeating it or losing its rejection.
    void Promise.resolve()
      .then(async () => {
        if (!active) return;
        if (!admissible) {
          void unavailable();
          return;
        }
        attempt.current = admitRunModelOnce(attempt.current, {
          key,
          file,
          modelId,
          modelIds,
          openModel,
          inspect,
        });
        if ((await attempt.current.result) === false && active) void unavailable();
      })
      .catch(() => {
        if (active) void unavailable();
      });
    return () => {
      active = false;
    };
  }, [params, key, origin, state, canvasId, nodes, scope, modelIds, openModel, inspect, navigate]);
  return null;
}
function RoutedRunModel(props: Props) {
  const [params] = useSearchParams();
  const canViewRun = useAuthorizationStore((state) => state.userPermissions.canViewRun);
  if (params.has('fromWorksheet')) return <WorksheetFlowEntry {...props} />;
  const target = readCanvasModelDestination(params);
  if (!target) return null;
  const activeModelId = target.file ? props.inspectedNodeId : props.activeModelId;
  const origin = canViewRun && params.has('fromRun') && activeModelId === target.modelId;
  return (
    <>
      <ResolveRunModel {...props} params={params} />
      {origin && <RunModelReturn params={params} />}
    </>
  );
}
export function CanvasRunModelRouteEntry(props: Props) {
  return useInRouterContext() ? <RoutedRunModel {...props} /> : null;
}
