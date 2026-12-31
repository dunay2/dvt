/** Keep inspection local to the visible revision and replay only an explicit observation intent. */
import {
  CANVAS_POSTGRES_PLAN_HISTORY_LIMIT,
  type CanvasPostgresPlanEvidence,
} from '@dvt/contracts';
import { useLayoutEffect, useRef, useState } from 'react';
import type { CanvasPlanActions } from './canvasDvtSubstraitOutputProjection';

type Saved = readonly CanvasPostgresPlanEvidence[];
type Inspection = Readonly<{
  plans: CanvasPlanActions;
  rows: Saved;
  selected?: string;
  pending: boolean;
  failure?: { requestId?: string };
}>;

export function useCanvasPlanHistory(plans: CanvasPlanActions) {
  const [state, setState] = useState<Inspection>();
  const sequence = useRef(0);
  const current = state?.plans === plans ? state : undefined;
  useLayoutEffect(
    () => () => {
      sequence.current += 1;
    },
    [plans]
  );

  async function load(rows: Saved, requestId?: string) {
    const intent = ++sequence.current;
    setState({ plans, rows, pending: true });
    const active = () => intent === sequence.current;
    try {
      if (requestId === undefined) {
        const history = await plans.list();
        if (!active()) return;
        if (history.length) {
          setState({ plans, rows: history, pending: false });
          return;
        }
        requestId = crypto.randomUUID();
      }
      const receipt = await plans.record(requestId);
      if (!active()) return;
      const prior = rows.filter((row) => row.requestId !== receipt.requestId);
      setState({
        plans,
        rows: [receipt, ...prior].slice(0, CANVAS_POSTGRES_PLAN_HISTORY_LIMIT),
        pending: false,
      });
    } catch {
      if (active())
        setState({ plans, rows, pending: false, failure: requestId ? { requestId } : {} });
    }
  }

  function onOpenChange(open: boolean) {
    if (open) {
      void load([]);
      return;
    }
    sequence.current += 1;
    setState(undefined);
  }

  const rows = current?.rows ?? [];
  return {
    open: current !== undefined,
    onOpenChange,
    rows,
    selected: rows.find((row) => row.requestId === current?.selected) ?? rows[0],
    pending: current?.pending,
    failed: current?.failure !== undefined,
    retry: () => void load(rows, current?.failure?.requestId),
    refresh: () => void load(rows, crypto.randomUUID()),
    select: (selected: string) =>
      setState((previous) => (previous ? { ...previous, selected } : undefined)),
  };
}
