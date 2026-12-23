// @vitest-environment jsdom
/** A failed save must not promote the optimistically displayed table to a runnable revision. */
import React, { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { createRoot } from 'react-dom/client';
import { it, expect, vi, afterEach } from 'vitest';
import { buildController, type CanvasController } from '../Canvas.test.controller';
import {
  buildCanvasHarnessRemoteDraftRecord,
  projectCanvasHarnessRemoteDraftRecord,
} from './useCanvasController.test.draftRecord';
import { useCanvasDestinationRecovery } from './useCanvasDestinationRecovery';
import {
  PendingDestination,
  PendingDestinations,
} from '../../components/canvas/PendingDestination';

afterEach(() => {
  vi.unstubAllGlobals();
});
const model = {
  id: 'm3',
  name: 'Enteros',
  kind: 'dvt:transform',
  pluginId: 'dvt',
  status: 'idle',
  role: 'transform',
  tags: [],
} as const;
type Scenario = 'definition' | 'inherited' | 'own';
function saved(
  materialized: 'view' | 'table',
  scenario: Scenario
): NonNullable<CanvasController['acknowledgedDraft']> {
  const record = projectCanvasHarnessRemoteDraftRecord(
    buildCanvasHarnessRemoteDraftRecord({
      nodeIds: ['m3'],
      nodePositions: { m3: { x: 0, y: 0 } },
      edges: [],
    })
  )!;
  const node = { ...model, tags: [], metadata: { config: { materialized } } };
  const instance = {
    ...model,
    tags: [],
    definitionId: 'base',
    ...(scenario === 'own' && { instancePublication: { materialized } }),
  };
  const base = {
    ...node,
    id: 'base',
    metadata: { config: { materialized: scenario === 'own' ? 'view' : materialized } },
  };
  const nodes = scenario === 'definition' ? [node] : [base, instance];
  const membership = { nodes, nodeIds: nodes.map((n) => n.id) };
  return {
    ...record,
    draft: {
      ...record.draft,
      ...membership,
      canvases: record.draft.canvases?.map((canvas) => ({ ...canvas, ...membership })),
    },
  };
}
it.each<Scenario>(['definition', 'inherited', 'own'])(
  'blocks planning and running until the matching table is acknowledged (%s)',
  async (scenario) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const preview = vi.fn(async () => {});
    const start = vi.fn(async () => {});
    const inspect = vi.fn(() => false);
    const baseline = saved('view', scenario);
    const controller = buildController({
      activeCanvasId: baseline.draft.canvas.id,
      acknowledgedDraft: baseline,
      inspectorGraphNodes: [
        { ...model, tags: [], metadata: { config: { materialized: 'table' } } },
      ],
      draftSaveStatus: 'failed',
      handlePreviewExecutionPlan: preview,
      handleStartRun: start,
      handleInspectNode: inspect,
    });
    const selectCard = vi.fn();
    let guarded = controller;
    function Host({ value }: { value: CanvasController }): React.JSX.Element {
      const result = useCanvasDestinationRecovery(value);
      guarded = result.controller;
      return (
        <PendingDestinations.Provider value={result.notice}>
          <div onPointerDown={selectCard}>
            <PendingDestination id="m3" />
          </div>
        </PendingDestinations.Provider>
      );
    }
    const container = document.createElement('div');
    const root = createRoot(container);
    try {
      await act(async () => root.render(<Host value={controller} />));
      const review = container.querySelector<HTMLButtonElement>(
        '[data-slot="pending-destination"]'
      )!;
      fireEvent.pointerDown(review);
      fireEvent.click(review);
      expect(selectCard).not.toHaveBeenCalled();
      expect(inspect).toHaveBeenCalledExactlyOnceWith('m3', 'general');
      await guarded.handlePreviewExecutionPlan();
      await guarded.handleStartRun();
      expect(inspect).toHaveBeenCalledWith('m3', 'general');
      expect(preview).not.toHaveBeenCalled();
      expect(start).not.toHaveBeenCalled();
      expect(await guarded.flushDraftForExecution()).toMatchObject({ ok: false });
      await act(async () =>
        root.render(
          <Host
            value={{
              ...controller,
              draftSaveStatus: 'saved',
              acknowledgedDraft: saved('table', scenario),
            }}
          />
        )
      );
      expect(container.querySelector('[data-slot="pending-destination"]')).toBeNull();
      await guarded.handlePreviewExecutionPlan();
      expect(preview).toHaveBeenCalledOnce();
    } finally {
      act(() => root.unmount());
    }
  }
);
