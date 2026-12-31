/** Resolve one navigation against the published graph, using the guarded tab command for changes. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CanvasRouteState } from './canvasDraftPresentationModel';
import type { SelectProjectCanvas } from './canvasProjectCanvasLifecycle';
import type { WorksheetDestination } from './worksheetFlowDestination';

export type WorksheetFlowContext = Readonly<{
  canvasId: string | null;
  activeModelId?: string | null | undefined;
  state: CanvasRouteState;
  documents?: readonly { id: string }[] | undefined;
  selectCanvas?: SelectProjectCanvas | undefined;
  canSelectCanvas?: boolean | undefined;
  saving?: boolean | undefined;
  documentMembers?: readonly string[] | undefined;
  modelIds: ReadonlySet<string>;
  openModel: (id: string) => void;
}>;

type Phase = 'pending' | 'opening' | 'accepted' | 'rejected' | 'invalid' | 'missing' | 'denied';
const waiting = new Set<CanvasRouteState>(['loading_graph', 'loading_backend']);
const ready = new Set<CanvasRouteState>(['ready', 'empty']);

function checkMember(context: WorksheetFlowContext, modelId: string | null): Phase {
  if (modelId == null) return 'accepted';
  if (context.documentMembers?.includes(modelId) === false) return 'missing';
  return context.modelIds.has(modelId) ? 'opening' : 'missing';
}

function assess(context: WorksheetFlowContext, target: WorksheetDestination): Phase | 'switch' {
  if (waiting.has(context.state)) return 'pending';
  if (!ready.has(context.state)) return 'missing';
  if (context.saving) return 'pending';
  if (context.canvasId === target.canvasId) return checkMember(context, target.modelId);
  const documents = context.documents?.filter((doc) => doc.id === target.canvasId);
  if (documents?.length !== 1) return 'missing';
  return context.canSelectCanvas && context.selectCanvas ? 'switch' : 'denied';
}

type ActiveEntry = { live: boolean; issued: boolean };

function requestCanvas(
  entry: ActiveEntry,
  select: SelectProjectCanvas,
  target: WorksheetDestination,
  settle: (phase: Phase) => void
) {
  if (entry.issued) return;
  entry.issued = true;
  const stillCurrent = () => entry.live;
  const commit = (phase: Phase) => {
    if (stillCurrent()) settle(phase);
  };
  select(target.canvasId, () => commit('opening'), {
    requiredModelId: target.modelId ?? undefined,
    stillCurrent,
    onRejected: () => commit('rejected'),
  });
}

function useAdmittedModel(
  context: WorksheetFlowContext,
  target: WorksheetDestination | null,
  phase: Phase,
  setPhase: (phase: Phase) => void
) {
  const opened = useRef(false);
  useEffect(() => {
    if (phase !== 'opening' || !target) return;
    if (opened.current) return;
    const step = assess(context, target);
    if (step === 'pending') return;
    if (step === 'opening' && target.modelId != null) {
      opened.current = true;
      context.openModel(target.modelId);
      setPhase('accepted');
    } else setPhase(step === 'accepted' ? 'accepted' : 'missing');
  }, [phase, context, target, setPhase]);
}

export function useWorksheetFlowEntry(
  context: WorksheetFlowContext,
  target: WorksheetDestination | null
): Phase {
  const [phase, setPhase] = useState<Phase>(target ? 'pending' : 'invalid');
  const lifecycle = useRef<ActiveEntry>({ live: false, issued: false });
  useLayoutEffect(() => {
    const entry = lifecycle.current;
    entry.live = true;
    return () => {
      entry.live = false;
    };
  }, []);
  useEffect(() => {
    if (phase !== 'pending' || !target) return;
    const step = assess(context, target);
    if (step === 'switch') {
      requestCanvas(lifecycle.current, context.selectCanvas!, target, setPhase);
      return;
    }
    if (!lifecycle.current.issued) setPhase(step);
  }, [context, phase, target]);
  useAdmittedModel(context, target, phase, setPhase);
  return phase;
}
