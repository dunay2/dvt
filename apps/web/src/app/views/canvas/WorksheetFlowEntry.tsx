/** Keep an explicit worksheet destination visible while the requested Flow is being resolved. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Button } from '../../components/ui/button';
import { Dialog, DialogTitle, DialogDescription, DialogContent } from '../../components/ui/dialog';
import { useSessionContext } from '../../services/AppServicesContext';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { type WorksheetFlowContext, useWorksheetFlowEntry } from './useWorksheetFlowEntry';
import { readWorksheetDestination, type WorksheetDestination } from './worksheetFlowDestination';
import { worksheetFlowEntryCopy } from './worksheetFlowEntryCopy';

function useReleaseWorksheetLink(
  context: WorksheetFlowContext,
  target: WorksheetDestination | null
) {
  const navigate = useNavigate();
  const link = useRef<'opening' | 'displayed' | 'released'>('opening');
  const { canvasId, activeModelId } = context;
  useEffect(() => {
    if (!target || link.current === 'released') return;
    if (target.modelId === activeModelId) link.current = 'displayed';
    const leftModel = link.current === 'displayed' && target.modelId !== activeModelId;
    if (canvasId === target.canvasId && !leftModel) return;
    // A protected loader can re-render this same entry before the replacement commits.
    link.current = 'released';
    void navigate('/canvas', { replace: true });
  }, [canvasId, activeModelId, target, navigate]);
}

function Request({
  context,
  target,
  retry,
}: Readonly<{
  context: WorksheetFlowContext;
  target: WorksheetDestination | null;
  retry: () => void;
}>) {
  const phase = useWorksheetFlowEntry(context, target);
  useReleaseWorksheetLink(context, phase === 'accepted' ? target : null);
  if (phase === 'accepted' || phase === 'opening') return null;
  return <DestinationDialog phase={phase} target={target} retry={retry} />;
}

function DestinationDialog({
  phase,
  target,
  retry,
}: Readonly<{
  phase: Exclude<ReturnType<typeof useWorksheetFlowEntry>, 'accepted' | 'opening'>;
  target: WorksheetDestination | null;
  retry: () => void;
}>) {
  const language = useApplicationLanguageStore((store) => store.language);
  const navigate = useNavigate();
  const copy = worksheetFlowEntryCopy[language];
  const back = () => void navigate('/canvas', { replace: true });
  if (phase === 'pending') {
    return (
      <div
        data-slot="worksheet-flow-pending"
        className="absolute top-2 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-md border bg-(--surface-panel) px-3 text-sm"
      >
        <span role="status">{target?.modelId === null ? copy.openingFlow : copy.pending}</span>
        <Button type="button" size="sm" variant="ghost" onClick={back}>
          {copy.back}
        </Button>
      </div>
    );
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) back();
      }}
    >
      <DialogContent data-slot="worksheet-flow-unavailable">
        <DialogTitle>{copy.title}</DialogTitle>
        <DialogDescription>{copy[phase]}</DialogDescription>
        {target && (
          <p className="break-all text-xs">
            {[target.canvasId, target.modelId].filter(Boolean).join(' · ')}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={back}>
            {copy.back}
          </Button>
          <Button type="button" data-slot="worksheet-flow-retry" onClick={retry}>
            {copy.retry}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function WorksheetFlowEntry(context: WorksheetFlowContext) {
  const { key, search } = useLocation();
  const [attempt, setAttempt] = useState(0);
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot,
    session.getWorkspaceScopeSnapshot
  );
  const target = useMemo(
    () => readWorksheetDestination(new URLSearchParams(search), scope),
    [search, scope]
  );
  const identity = JSON.stringify([
    key,
    search,
    scope.tenantId,
    scope.projectId,
    scope.environmentId,
    attempt,
  ]);
  return (
    <Request
      key={identity}
      context={context}
      target={target}
      retry={() => setAttempt((n) => n + 1)}
    />
  );
}
