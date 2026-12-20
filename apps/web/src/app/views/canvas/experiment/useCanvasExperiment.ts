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
  if (!Number.isInteger(limit) || limit < 1 || limit > TRANSFORM_DATA_SAMPLE_MAX_LIMIT)
    return undefined;
  if (!volume.trim()) return { limit };
  const targetVolume = Number(volume);
  if (Number.isSafeInteger(targetVolume) && targetVolume > 0) return { limit, targetVolume };
  return undefined;
}

export function useCanvasExperiment(actions: ExperimentActions) {
  const [view, setView] = useState<State>();
  const current = view?.actions === actions ? view : undefined;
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
    let retry = intent;
    try {
      if (intent) await actions.measure(intent);
      retry = undefined;
      if (busy.current !== id) return;
      const history = await actions.list();
      if (busy.current === id)
        setView({ actions, history, selection: intent?.requestId ?? current?.selection });
    } catch (error) {
      const failure = error instanceof CanvasExperimentError ? error.reason : 'unavailable';
      if (busy.current === id) setView({ actions, failure, intent: retry });
    } finally {
      if (busy.current === id) busy.current = undefined;
    }
  }

  function onOpenChange(open: boolean) {
    if (open) {
      void load();
      return;
    }
    busy.current = undefined;
    setView(undefined);
  }
  function execute(values: Parameters) {
    if (current?.history) void load({ ...values, requestId: crypto.randomUUID() });
  }
  const rows = current?.history?.experiments ?? [];
  return {
    current,
    onOpenChange,
    execute,
    refresh: () => void load(),
    retry: () => void load(current?.intent),
    selected: rows.find((item) => item.request.requestId === current?.selection) ?? rows[0],
    select: (selection: string) => {
      if (current?.history) setView({ ...current, selection });
    },
  };
}

export type ExperimentController = ReturnType<typeof useCanvasExperiment>;
