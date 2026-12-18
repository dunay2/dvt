import { describe, expect, it, vi } from 'vitest';
import { DVT_REJECTIONS } from '@dvt/contracts';

import type { PlanPreviewOutcome } from '../../ports/plans';
import { buildCanvasModalHostProps } from './canvasModalHostPropsBuilder';
import { useCanvasWorkspaceMenuContributionStore } from './canvasWorkspaceMenuContributionStore';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';

vi.mock('./useCanvasWorkbenchFocus', () => ({ focusAfterCanvasNavigation: vi.fn() }));

describe('buildCanvasModalHostProps', () => {
  it('passes the retained preview outcome through without reinterpreting it', () => {
    const outcome: PlanPreviewOutcome = {
      kind: 'selection-rejected',
      rejection: {
        code: 'REJECTED',
        reason: 'Select at least one executable resource.',
      },
    };
    const source = {
      planModalOpen: true,
      setPlanModalOpen: vi.fn(),
      currentPlan: null,
      latestPreviewOutcome: outcome,
      canStartRun: false,
      planRunReadiness: {
        rail: 'ObservePlanRunReadiness',
        status: 'blocked',
        blockers: ['plan_integrity'],
        summary: 'Preview blocked',
      },
      handleStartRun: vi.fn(),
    } as unknown as Parameters<typeof buildCanvasModalHostProps>[0];

    const props = buildCanvasModalHostProps(source);

    expect(props.planPreview.outcome).toBe(outcome);
    expect(props.planPreview.repair).toBeUndefined();
    props.planPreview.onClose();
    expect(source.setPlanModalOpen).toHaveBeenCalledExactlyOnceWith(false);
    expect(source.handleStartRun).not.toHaveBeenCalled();
  });

  it('opens the rejected Model on its Canvas and focuses its materialization control', () => {
    vi.stubGlobal('CSS', { escape: (value: string) => value });
    const workspace = useCanvasWorkspaceMenuContributionStore.getState();
    const browser = { canvasId: 'canvas-orders', mode: null, onBrowse: vi.fn(), onCanvas: vi.fn() };
    workspace.registerModelBrowser(browser);
    try {
      const handleInspectNode = vi.fn(() => true);
      const controller = {
        activeCanvasId: browser.canvasId,
        latestPreviewOutcome: {
          kind: 'selection-rejected',
          rejection: DVT_REJECTIONS.runDispositionUnsupported,
          affectedModel: { nodeId: 'orders', name: 'Orders' },
        },
        inspectorGraphNodes: [{ id: 'orders' }],
        handleInspectNode,
        planRunReadiness: { summary: '' },
      } as unknown as Parameters<typeof buildCanvasModalHostProps>[0];

      const { repair } = buildCanvasModalHostProps(controller).planPreview;
      expect(repair).toBeDefined();
      repair?.open();
      expect(handleInspectNode).toHaveBeenCalledWith('orders', 'general');
      expect(browser.onCanvas).toHaveBeenCalledExactlyOnceWith();
      expect(browser.onCanvas.mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(focusAfterCanvasNavigation).mock.invocationCallOrder[0]!
      );
      expect(focusAfterCanvasNavigation).toHaveBeenCalledWith(
        expect.stringContaining('[data-model-id="orders"] [name="dvt-transform-materialization"]'),
        expect.stringContaining(
          '[data-model-id="orders"] [name^="dvt-transform-"][aria-invalid="true"]'
        )
      );
      expect(
        buildCanvasModalHostProps({ ...controller, inspectorGraphNodes: [] }).planPreview.repair
      ).toBeUndefined();
    } finally {
      workspace.clearModelBrowser(browser);
      vi.unstubAllGlobals();
    }
  });
});
