import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  buildInspectorFixtureNode,
  createCanvasRouteHarness,
  expectBlockedCanvasRouteState,
  expectCanvasBootstrapState,
  expectCanvasRegistryClosed,
  expectCanvasSurfaceState,
  expectPrimaryCanvasActionsBlocked,
  renderCanvasRouteWithController,
  type CanvasRouteHarness,
} from './Canvas.test.support';

describe('Canvas route backend and recovery priority', () => {
  let harness: CanvasRouteHarness;

  beforeEach(() => {
    harness = createCanvasRouteHarness();
  });

  afterEach(() => {
    harness.cleanup();
  });

  it('renders a governed error state when the graph snapshot fails before any nodes are available', async () => {
    await renderCanvasRouteWithController(harness, {
      graphErrorMessage: 'workspace graph unavailable',
    });

    expectCanvasSurfaceState({
      harness,
      text: 'Flow unavailable',
      extraText: 'workspace graph unavailable',
      slot: 'canvas-error-state',
      viewportVisible: false,
    });
    expectCanvasBootstrapState({
      routeState: 'error_graph',
      readinessStatus: 'failed',
      readinessDetail: 'workspace graph unavailable',
    });
  });

  it.each([
    ['retired-canvas-kind', 'Retired canvas'],
    ['dbt', 'dbt canvas'],
  ])('blocks unregistered Flow type %s', async (kind, title) => {
    const message = `Cannot open saved Flow type "${kind}" because no runtime registration is available.`;
    await renderCanvasRouteWithController(harness, {
      canvasDocument: {
        kind,
        title,
      },
      inspectorNode: buildInspectorFixtureNode(),
      canEditInspectorNode: true,
      userPermissions: {
        canPlan: true,
        canRun: true,
        canEditEdges: true,
        canPersistGraphDraft: true,
        canManagePlugins: false,
        canManageRBAC: false,
      },
    });

    expectCanvasSurfaceState({
      harness,
      text: 'Flow unavailable',
      extraText: message,
      slot: 'canvas-error-state',
      viewportVisible: false,
    });
    expectPrimaryCanvasActionsBlocked(harness.container);
    expectCanvasRegistryClosed();
    expect(harness.container.querySelector('input[name="node-name"]')).toBeNull();
    expectCanvasBootstrapState({
      routeState: 'error_graph',
      readinessStatus: 'failed',
      readinessDetail: message,
    });
  });

  it('blocks the canvas surface when backend readiness is not satisfied', async () => {
    await renderCanvasRouteWithController(harness, {
      backendReady: false,
      backendBlockMessage: 'Readiness not satisfied: database_not_configured.',
    });

    expectBlockedCanvasRouteState({
      harness,
      text: 'Backend not ready',
      detail: 'Readiness not satisfied: database_not_configured.',
      routeState: 'blocked_backend',
      readinessStatus: 'complete',
    });
  });

  it('keeps the backend blocker as the primary surface when the Log tab is active', async () => {
    await renderCanvasRouteWithController(
      harness,
      {
        backendReady: false,
        backendBlockMessage: 'Readiness not satisfied: database_not_configured.',
      },
      {
        initialEntry: '/canvas/logs',
      }
    );

    expectBlockedCanvasRouteState({
      harness,
      text: 'Backend not ready',
      detail: 'Readiness not satisfied: database_not_configured.',
      routeState: 'blocked_backend',
      readinessStatus: 'complete',
    });
    expect(harness.container.querySelector('[data-slot="canvas-workbench-log-panel"]')).toBeNull();
  });

  it('prioritizes backend blocked route state over draft recovery banners', async () => {
    await renderCanvasRouteWithController(harness, {
      backendReady: false,
      backendBlockMessage: 'Readiness not satisfied: database_not_configured.',
      draftRecoveryReason: 'missing_remote',
      draftStatusState: {
        label: 'Draft missing',
        tone: 'warning',
        showReloadAction: true,
        persistence: 'blocked',
      },
    });

    expect(harness.container.querySelector('[data-slot="canvas-blocked-state"]')).not.toBeNull();
    expect(
      harness.container.querySelector('[data-slot="canvas-missing-remote-draft-state"]')
    ).toBeNull();
    expectCanvasBootstrapState({
      routeState: 'blocked_backend',
      readinessStatus: 'complete',
      readinessDetail: 'Readiness not satisfied: database_not_configured.',
    });
  });

  it('keeps Canvas route commands hidden on blocked backend route even when draft reload remains available', async () => {
    await renderCanvasRouteWithController(harness, {
      backendReady: false,
      backendBlockMessage: 'Readiness not satisfied: database_not_configured.',
      draftRecoveryReason: 'missing_remote',
      draftStatusState: {
        label: 'Draft missing',
        tone: 'warning',
        showReloadAction: true,
        persistence: 'blocked',
      },
    });

    expectPrimaryCanvasActionsBlocked(harness.container);
    expect(harness.container.textContent).not.toContain('Reload latest draft');
  });
});
