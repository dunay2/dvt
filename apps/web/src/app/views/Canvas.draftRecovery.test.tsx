import { act } from 'react';
import {
  buildCanvasHarnessRemoteDraftRecord,
  projectCanvasHarnessRemoteDraftRecord,
} from './canvas/useCanvasController.test.draftRecord';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useCanvasWorkspaceMenuContributionStore,
  type CanvasWorkspaceMenuContribution,
} from './canvas/canvasWorkspaceMenuContributionStore';

import {
  createCanvasRouteHarness,
  findCanvasButton,
  getPrimaryCanvasButtons,
  renderCanvasRouteWithController,
} from './Canvas.test.support';

function expectCanvasActionsPaused(container: ParentNode): void {
  const { layoutButton, planButton, runButton } = getPrimaryCanvasButtons(container);

  expect(layoutButton).toBeUndefined();
  expect(planButton).toBeUndefined();
  expect(runButton).toBeUndefined();
  expect(container.querySelector('[data-slot="canvas-draft-save-status"]')).not.toBeNull();
}

describe('Canvas route draft recovery', () => {
  let harness: ReturnType<typeof createCanvasRouteHarness>;

  beforeEach(() => {
    harness = createCanvasRouteHarness();
  });

  afterEach(() => {
    harness.cleanup();
  });

  it('withdraws document navigation while the previous selection is saving', async () => {
    const select = vi.fn();
    const persistedDraft = projectCanvasHarnessRemoteDraftRecord(
      buildCanvasHarnessRemoteDraftRecord({ nodeIds: [], nodePositions: {}, edges: [] })
    );
    const renderStatus = (draftSaveStatus: 'saved' | 'saving'): Promise<void> =>
      renderCanvasRouteWithController(harness, {
        draftSaveStatus,
        canAddCanvasDocument: true,
        persistedDraft,
        handleSelectCanvasDocument: select,
      });
    const command = (): CanvasWorkspaceMenuContribution['onSelectCanvas'] =>
      useCanvasWorkspaceMenuContributionStore.getState().contribution?.onSelectCanvas;
    await renderCanvasRouteWithController(harness, {
      draftSaveStatus: 'saved',
      canAddCanvasDocument: true,
      persistedDraft: null,
      handleSelectCanvasDocument: select,
    });
    expect(command()).toBeUndefined();
    await renderCanvasRouteWithController(harness, {
      draftSaveStatus: 'saved',
      canAddCanvasDocument: false,
      persistedDraft,
      handleSelectCanvasDocument: select,
    });
    expect(command()).toBeUndefined();
    await renderStatus('saving');
    expect(command()).toBeUndefined();
    await renderStatus('saved');
    await act(async () => command()?.('next'));
    expect(select).toHaveBeenCalledExactlyOnceWith('next');
  });

  it.each([
    {
      reason: 'missing_remote',
      label: 'Draft missing',
      tone: 'warning',
      slot: 'canvas-missing-remote-draft-state',
      message: 'Persisted draft no longer exists',
    },
    {
      reason: 'stale_conflict',
      label: 'Stale version',
      tone: 'danger',
      slot: 'canvas-stale-draft-state',
      message: undefined,
    },
    {
      reason: 'projection_gap',
      label: 'Projection gap',
      tone: 'warning',
      slot: 'canvas-draft-projection-gap-state',
      message: 'Persisted draft is ahead of the current protected draft authority',
    },
  ] as const)(
    'retains inspection and pauses Canvas actions during $reason recovery',
    async ({ reason, label, tone, slot, message }) => {
      const reloadLatestDraft = vi.fn();
      await renderCanvasRouteWithController(harness, {
        draftRecoveryReason: reason,
        draftStatusState: { label, tone, showReloadAction: true, persistence: 'blocked' },
        reloadLatestDraft,
      });
      expect(harness.container.querySelector('[data-slot="canvas-viewport"]')).not.toBeNull();
      expect(harness.container.querySelector(`[data-slot="${slot}"]`)).not.toBeNull();
      if (message) expect(harness.container.textContent).toContain(message);
      expectCanvasActionsPaused(harness.container);
      expect(
        findCanvasButton(harness.container, 'Adopt current protected draft authority')
      ).toBeUndefined();
      const reload = findCanvasButton(harness.container, 'Reload latest draft');
      expect(reload).toBeDefined();
      await act(async () => reload!.click());
      expect(reloadLatestDraft).toHaveBeenCalledOnce();
    }
  );

  it('yields to the graph error route state when recovery and graph failure coexist', async () => {
    await renderCanvasRouteWithController(harness, {
      graphErrorMessage: 'workspace graph unavailable',
      draftRecoveryReason: 'stale_conflict',
      draftStatusState: {
        label: 'Stale version',
        tone: 'danger',
        showReloadAction: true,
        persistence: 'blocked',
      },
    });

    expect(harness.container.querySelector('[data-slot="canvas-error-state"]')).not.toBeNull();
    expect(harness.container.querySelector('[data-slot="canvas-stale-draft-state"]')).toBeNull();
  });
});
