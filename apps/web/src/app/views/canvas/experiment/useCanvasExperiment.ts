/** Keep reads and explicit measurement intents local to one model revision. */
import {
  TRANSFORM_DATA_SAMPLE_MAX_LIMIT,
  type CanvasPostgresExperimentHistory,
} from '@dvt/contracts';
import { useLayoutEffect, useRef, useState } from 'react';
import {
  CanvasExperimentError,
  type ExperimentFailure,
} from '../../../ports/canvasPostgresExperiment';
import type { ExperimentActions, ExperimentIntent } from './bindExperiments';

type Parameters = Omit<ExperimentIntent, 'requestId'>;
type State = Readonly<{
  actions: ExperimentActions;
  pending?: 'measuring' | 'loading';
  failure?: ExperimentFailure;
  intent?: ExperimentIntent | undefined;
  history?: CanvasPostgresExperimentHistory;
  selection?: string | undefined;
}>;

export function measurementParameters(rows: string, volume: string): Parameters | undefined {
  const limit = Number(rows);
  if (!Number.isInteger(limit)) return undefined;
  if (limit < 1 || limit > TRANSFORM_DATA_SAMPLE_MAX_LIMIT) return undefined;
  if (!volume.trim()) return { limit };
  const targetVolume = Number(volume);
  if (Number.isSafeInteger(targetVolume) && targetVolume > 0) return { limit, targetVolume };
  return undefined;
}

async function readAfterMeasurement(
  actions: ExperimentActions,
  active: () => boolean,
  intent?: ExperimentIntent,
  selection?: string
): Promise<State | undefined> {
  let retry = intent;
  try {
    if (intent) await actions.measure(intent);
    retry = undefined;
    if (!active()) return undefined;
    const history = await actions.list();
    return { actions, history, selection: intent?.requestId ?? selection };
  } catch (error) {
    const failure = error instanceof CanvasExperimentError ? error.reason : 'unavailable';
    return { actions, failure, intent: retry };
  }
}

function selectedReceipt(current: State | undefined) {
  if (!current?.history) return;
  const rows = current.history.experiments;
  return rows.find((item) => item.request.requestId === current.selection) ?? rows[0];
}

function displayRequest(view: State | undefined, actions: ExperimentActions): State | undefined {
  return view?.actions === actions ? view : undefined;
}

function useExperimentRequest(actions: ExperimentActions) {
  const [view, setView] = useState<State>();
  const current = displayRequest(view, actions);
  const busy = useRef<symbol | undefined>(undefined);
  useLayoutEffect(
    () => () => {
      busy.current = undefined;
    },
    [actions]
  );

  async function load(intent?: ExperimentIntent) {
    if (busy.current) return;
    const id = Symbol();
    busy.current = id;
    setView({ actions, pending: intent ? 'measuring' : 'loading' });
    const next = await readAfterMeasurement(
      actions,
      () => busy.current === id,
      intent,
      current?.selection
    );
    if (!next || busy.current !== id) return;
    busy.current = undefined;
    setView(next);
  }

  function close() {
    busy.current = undefined;
    setView(undefined);
  }
  function select(selection: string) {
    if (current?.history) setView({ ...current, selection });
  }
  return { current, select, close, load };
}

export function useCanvasExperiment(actions: ExperimentActions) {
  const { current, select, close, load } = useExperimentRequest(actions);
  function onOpenChange(open: boolean) {
    if (open) void load();
    else close();
  }
  function execute(values: Parameters) {
    if (current?.history) void load({ ...values, requestId: crypto.randomUUID() });
  }
  return {
    current,
    onOpenChange,
    execute,
    refresh: () => void load(),
    retry: () => void load(current?.intent),
    selected: selectedReceipt(current),
    select,
  };
}

export type ExperimentController = ReturnType<typeof useCanvasExperiment>;
