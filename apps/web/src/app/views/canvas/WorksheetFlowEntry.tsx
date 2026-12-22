/** Keep an explicit worksheet destination visible while the requested Flow is being resolved. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
  target: WorksheetDestination | null,
  admitted: boolean
) {
  const navigate = useNavigate();
  const displayed = useRef(false);
  useEffect(() => {
    if (!admitted || !target) return;
    const { canvasId, activeModelId } = context;
    if (target.modelId === activeModelId) displayed.current = true;
    const leftModel = displayed.current && target.modelId !== activeModelId;
    if (canvasId !== target.canvasId || leftModel) void navigate('/canvas', { replace: true });
  }, [context, target, admitted, navigate]);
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
  useReleaseWorksheetLink(context, target, phase === 'accepted');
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
  const target = readWorksheetDestination(new URLSearchParams(search), scope);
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
