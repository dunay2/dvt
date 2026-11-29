import { act } from 'react';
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
    const renderStatus = (draftSaveStatus: 'saved' | 'saving'): Promise<void> =>
      renderCanvasRouteWithController(harness, {
        draftSaveStatus,
        handleSelectCanvasDocument: select,
      });
    const command = (): CanvasWorkspaceMenuContribution['onSelectCanvas'] =>
      useCanvasWorkspaceMenuContributionStore.getState().contribution?.onSelectCanvas;
    await renderStatus('saving');
    expect(command()).toBeUndefined();
    await renderStatus('saved');
    await act(async () => command()?.('next'));
    expect(select).toHaveBeenCalledExactlyOnceWith('next');
  });

  it('shows the missing-remote draft banner and disables canvas actions while keeping inspection visible', async () => {
    const reloadLatestDraft = vi.fn();
    await renderCanvasRouteWithController(harness, {
      draftRecoveryReason: 'missing_remote',
      draftStatusState: {
        label: 'Draft missing',
        tone: 'warning',
        showReloadAction: true,
        persistence: 'blocked',
      },
      reloadLatestDraft,
    });
    const reloadButton = findCanvasButton(harness.container, 'Reload latest draft');

    expect(harness.container.querySelector('[data-slot="canvas-viewport"]')).not.toBeNull();
    expect(
      harness.container.querySelector('[data-slot="canvas-missing-remote-draft-state"]')
    ).not.toBeNull();
    expect(harness.container.textContent).toContain('Persisted draft no longer exists');
    expectCanvasActionsPaused(harness.container);
    expect(reloadButton).not.toBeNull();
    expect(
      findCanvasButton(harness.container, 'Adopt current protected draft authority')
    ).toBeUndefined();

    await act(async () => {
      reloadButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(reloadLatestDraft).toHaveBeenCalledTimes(1);
  });

  it('shows the stale-draft banner and disables canvas actions until reload recovers the draft', async () => {
    const reloadLatestDraft = vi.fn();
    await renderCanvasRouteWithController(harness, {
      draftRecoveryReason: 'stale_conflict',
      draftStatusState: {
        label: 'Stale version',
        tone: 'danger',
        showReloadAction: true,
        persistence: 'blocked',
      },
      reloadLatestDraft,
    });
    const reloadButton = findCanvasButton(harness.container, 'Reload latest draft');

    expect(harness.container.querySelector('[data-slot="canvas-viewport"]')).not.toBeNull();
    expect(
      harness.container.querySelector('[data-slot="canvas-stale-draft-state"]')
    ).not.toBeNull();
    expectCanvasActionsPaused(harness.container);
    expect(reloadButton).not.toBeNull();

    await act(async () => {
      reloadButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(reloadLatestDraft).toHaveBeenCalledTimes(1);
  });

  it('shows the projection-gap banner and pauses canvas actions until recovery resolves it', async () => {
    const reloadLatestDraft = vi.fn();
    await renderCanvasRouteWithController(harness, {
      draftRecoveryReason: 'projection_gap',
      draftStatusState: {
        label: 'Projection gap',
        tone: 'warning',
        showReloadAction: true,
        persistence: 'blocked',
      },
      reloadLatestDraft,
    });
    const reloadButton = findCanvasButton(harness.container, 'Reload latest draft');

    expect(harness.container.querySelector('[data-slot="canvas-viewport"]')).not.toBeNull();
    expect(
      harness.container.querySelector('[data-slot="canvas-draft-projection-gap-state"]')
    ).not.toBeNull();
    expect(harness.container.textContent).toContain(
      'Persisted draft is ahead of the current protected draft authority'
    );
    expectCanvasActionsPaused(harness.container);
    expect(
      findCanvasButton(harness.container, 'Adopt current protected draft authority')
    ).toBeUndefined();

    await act(async () => {
      reloadButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(reloadLatestDraft).toHaveBeenCalledTimes(1);
  });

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
