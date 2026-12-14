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
function saved(materialized: string): NonNullable<CanvasController['acknowledgedDraft']> {
  const record = projectCanvasHarnessRemoteDraftRecord(
    buildCanvasHarnessRemoteDraftRecord({
      nodeIds: ['m3'],
      nodePositions: { m3: { x: 0, y: 0 } },
      edges: [],
    })
  )!;
  const node = { ...model, tags: [], metadata: { config: { materialized } } };
  return {
    ...record,
    draft: {
      ...record.draft,
      nodes: [node],
      canvases: record.draft.canvases?.map((canvas) => ({ ...canvas, nodes: [node] })),
    },
  };
}
it('blocks planning and running until the matching table is acknowledged', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const preview = vi.fn(async () => {});
  const start = vi.fn(async () => {});
  const inspect = vi.fn(() => false);
  const baseline = saved('view');
  const controller = buildController({
    activeCanvasId: baseline.draft.canvas.id,
    acknowledgedDraft: baseline,
    inspectorGraphNodes: [{ ...model, tags: [], metadata: { config: { materialized: 'table' } } }],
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
    const review = container.querySelector<HTMLButtonElement>('[data-slot="pending-destination"]')!;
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
          value={{ ...controller, draftSaveStatus: 'saved', acknowledgedDraft: saved('table') }}
        />
      )
    );
    expect(container.querySelector('[data-slot="pending-destination"]')).toBeNull();
    await guarded.handlePreviewExecutionPlan();
    expect(preview).toHaveBeenCalledOnce();
  } finally {
    act(() => root.unmount());
  }
});
