/** Verify that the shell and Problems use one reviewed destination and its permissions. */
import { describe, it, expect, vi } from 'vitest';
import { buildCanvasOperationalDrawerContribution } from './canvasOperationalDrawerContribution';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';

const orders = {
  allowData: false,
  activeRunId: null,
  canPlan: true,
  canPlanGraph: true,
  canStartRun: true,
  copy: resolveCanvasViewCopy('en'),
  onPreviewExecutionPlan: vi.fn(),
  onStartRun: vi.fn(),
  planRunReadiness: {
    rail: 'ObservePlanRunReadiness',
    status: 'ready',
    summary: 'Ready',
    blockers: [],
    outputReview: {
      canvasId: 'canvas',
      maxParallel: 1,
      outputs: [
        { id: 'sink-orders', name: 'Orders table' },
        { id: 'other', name: 'Orders' },
      ],
      selected: [
        {
          id: 'sink-orders',
          name: 'Orders table',
          modelId: 'orders',
          model: 'Orders',
          sources: ['sales'],
          target: 'public.orders',
        },
      ],
    },
  },
} satisfies Parameters<typeof buildCanvasOperationalDrawerContribution>[0];

describe('Flow command context', () => {
  it.each([
    ['orders', true],
    ['sink-orders', true],
    ['other', false],
    [undefined, true],
  ] as const)(
    'checks the actual model identity before offering Run for %s',
    (activeModelId, allowed) => {
      const onReviewPreviewOutput = vi.fn();
      const contribution = buildCanvasOperationalDrawerContribution({
        ...orders,
        activeModelId,
        onReviewPreviewOutput,
      });
      expect(contribution.preview.canPreview).toBe(allowed);
      expect(contribution.runs.canStartRun).toBe(allowed);
      expect(contribution.preview.destination).toContain('public.orders');
      if (allowed) {
        expect(contribution.preview.review).toBeUndefined();
        return;
      }
      expect(contribution.preview.review?.label).toContain('Orders table');
      expect(contribution.problems.items[0]?.message).toContain('Orders table');
      contribution.preview.review?.onReview();
      expect(onReviewPreviewOutput).toHaveBeenCalledOnce();
      expect(orders.onPreviewExecutionPlan).not.toHaveBeenCalled();
      expect(orders.onStartRun).not.toHaveBeenCalled();
    }
  );

  it.each([
    ['orders', true],
    ['canarias', true],
    ['foreign', false],
  ] as const)(
    'compares the inspected model %s with all reviewed outputs',
    (activeModelId, allowed) => {
      const { planRunReadiness } = orders;
      const { outputReview } = planRunReadiness;
      const second = {
        ...outputReview.selected[0]!,
        id: 'tf',
        name: 'Tenerife',
        modelId: 'canarias',
        target: 'public.tf',
      };
      const selection = { ...outputReview, selected: [...outputReview.selected, second] };
      const result = buildCanvasOperationalDrawerContribution({
        ...orders,
        activeModelId,
        planRunReadiness: { ...planRunReadiness, outputReview: selection },
      });
      expect(result.runs.canStartRun).toBe(allowed);
      expect(result.preview.destination).toContain('public.orders, public.tf');
      expect(result.preview.destination).toContain('Tenerife');
    }
  );

  it('refuses another output even when selection is read-only', () => {
    const result = buildCanvasOperationalDrawerContribution({ ...orders, activeModelId: 'other' });
    expect(result.runs.canStartRun).toBe(false);
    expect(result.preview.canPreview).toBe(false);
    expect(result.problems.items[0]?.action).toBeNull();
  });

  it('does not expose a plan action without planning permission', () => {
    const result = buildCanvasOperationalDrawerContribution({
      ...orders,
      canPlan: false,
      onReviewPreviewOutput: vi.fn(),
    });
    expect(result.preview.destination).toBeUndefined();
    expect(result.preview.canPreview).toBe(false);
    expect(result.preview.review).toBeUndefined();
  });

  it.each([0, 1, 2])('offers an attainable action with %i candidates', (count) => {
    const candidates = orders.planRunReadiness.outputReview.outputs.slice(0, count);
    const onReviewPreviewOutput = vi.fn();
    const result = buildCanvasOperationalDrawerContribution({
      ...orders,
      onReviewPreviewOutput,
      canPlanGraph: false,
      canStartRun: false,
      planRunReadiness: {
        rail: 'ObservePlanRunReadiness',
        status: 'blocked',
        summary: 'Check plan',
        blockers: ['plan_integrity'],
        diagnostic: {
          blocker: 'plan_integrity',
          message: 'Check output',
          outputCandidates: candidates,
        },
      },
    });
    const action = result.problems.items[0]?.action;
    expect(action?.label).toBe(count === 0 ? 'Review inputs' : 'Review Flow outputs');
    action?.onAction();
    expect(onReviewPreviewOutput).toHaveBeenCalledOnce();
    expect(orders.onPreviewExecutionPlan).not.toHaveBeenCalled();
  });
});
