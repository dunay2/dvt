// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';

import { mockExecutionPlan } from '../../../testing/fixtures/mockDbtData';
import { RunStartReceiptUnavailableError } from '../../ports/runs';
import { useUiLayoutStore } from '../../stores/uiLayoutStore';
import type { PlanViewModel } from '../../types/plans';
import { canvasViewCopy } from './copy';
import {
  buildCanonicalEdges,
  buildCanonicalNodes,
  buildRunnableExecutionPlan,
  createPlansServiceMock,
  createRunsServiceMock,
  renderExecutionActionsHarness,
  resetExecutionActionsTestDoubles,
  restoreExecutionActionsTestDoubles,
} from './useCanvasExecutionActions.test.support';

type ExecutionActionsHarness = ReturnType<typeof renderExecutionActionsHarness>;

async function renderRunStartHarness(
  args: {
    runsService?: ReturnType<typeof createRunsServiceMock>;
    currentPlan?: PlanViewModel | null;
    executionEnvironmentId?: string;
  } = {}
): Promise<{
  runsService: ReturnType<typeof createRunsServiceMock>;
  harness: ExecutionActionsHarness;
}> {
  const runsService = args.runsService ?? createRunsServiceMock();
  const currentPlan =
    'currentPlan' in args ? (args.currentPlan ?? null) : buildRunnableExecutionPlan();
  const harness = renderExecutionActionsHarness({
    plansService: createPlansServiceMock(),
    runsService,
    currentPlan,
    canonicalNodes: buildCanonicalNodes(),
    canonicalEdges: buildCanonicalEdges(),
    executionEnvironmentId: args.executionEnvironmentId,
  });

  await harness.render();

  return {
    runsService,
    harness,
  };
}

describe('useCanvasExecutionActions successful run start', () => {
  let harness: ExecutionActionsHarness | null = null;

  beforeEach(() => {
    resetExecutionActionsTestDoubles();
  });

  afterEach(() => {
    harness?.cleanup();
    harness = null;
    restoreExecutionActionsTestDoubles();
  });

  it('starts run with persisted plan and forwards run id to navigation', async () => {
    const startedScenario = await renderRunStartHarness({
      runsService: createRunsServiceMock({
        startRun: vi.fn(async () => ({
          runId: 'run-success',
          accepted: true,
        })),
      }),
    });
    harness = startedScenario.harness;

    expect(harness.text('can-start-run')).toBe('true');
    expect(harness.text('plan-run-readiness-status')).toBe('ready');
    expect(harness.text('plan-run-readiness-blockers')).toBe('none');
    expect(harness.text('plan-status-summary')).toBe(canvasViewCopy.planStatusPreviewReadyMessage);

    await harness.clickStartRun();

    expect(startedScenario.runsService.startRun).toHaveBeenCalledTimes(1);
    expect(startedScenario.runsService.startRun).toHaveBeenCalledWith({
      planRef: {
        ...mockExecutionPlan.planRef,
        sha256: 'c'.repeat(64),
      },
      workspaceScope: {
        tenantId: 'tenant',
        projectId: 'project',
        environmentId: 'env',
        targetAdapter: 'temporal',
      },
      selection: {
        mode: 'explicit',
        nodeIds: [
          'stg_orders',
          'stg_customers',
          'dim_store',
          'fct_sales',
          'test_not_null_store_id',
          'test_unique_order_id',
        ],
      },
    });
    expect(harness.shellFeedback.success).toHaveBeenCalledWith(canvasViewCopy.runStartedMessage);
    expect(harness.onRunStarted).toHaveBeenCalledWith('run-success');
  });

  it('starts run with the active canvas execution environment when selected', async () => {
    const startedScenario = await renderRunStartHarness({
      runsService: createRunsServiceMock({
        startRun: vi.fn(async () => ({
          runId: 'run-prod',
          accepted: true,
        })),
      }),
      executionEnvironmentId: 'prod',
    });
    harness = startedScenario.harness;

    await harness.clickStartRun();

    expect(startedScenario.runsService.startRun).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceScope: expect.objectContaining({
          tenantId: 'tenant',
          projectId: 'project',
          environmentId: 'prod',
        }),
      })
    );
  });

  it('only carries the pending attempt through explicit recovery in the original Flow', async () => {
    const startRun = vi
      .fn(async () => ({ runId: 'original', accepted: true }))
      .mockRejectedValueOnce(new RunStartReceiptUnavailableError('flow-attempt'));
    const started = await renderRunStartHarness({
      runsService: createRunsServiceMock({ startRun }),
    });
    harness = started.harness;
    await harness.clickStartRun();
    expect(harness.text('run-submission-message')).toBe(
      canvasViewCopy.runReceiptUnavailableMessage
    );
    expect(harness.onRunStarted).not.toHaveBeenCalled();
    await harness.openPlanModal();
    await harness.clickStartRun();
    expect(startRun).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ retryOf: 'flow-attempt' })
    );
    expect(harness.onRunStarted).toHaveBeenCalledWith('original');
    expect(harness.text('run-submission-message')).toBe('');
    await harness.clickStartRun();
    expect(startRun).toHaveBeenNthCalledWith(
      3,
      expect.not.objectContaining({ retryOf: expect.anything() })
    );
  });

  it.each([false, true])(
    'shows pending progress and fences a changed scope (%s)',
    async (changeScope) => {
      let acknowledge: () => void = () => undefined;
      const receipt = new Promise<{ runId: string; accepted: boolean }>((resolve) => {
        acknowledge = () => resolve({ runId: 'run-pending', accepted: true });
      });
      const startRun = vi.fn(() => receipt);
      const started = await renderRunStartHarness({
        runsService: createRunsServiceMock({ startRun }),
      });
      harness = started.harness;

      await harness.openPlanModal();
      await harness.clickStartRun();
      expect(harness.text('run-submission-message')).toBe(canvasViewCopy.runStartingMessage);
      expect(harness.text('can-start-run')).toBe('false');
      await harness.clickStartRun();
      expect(startRun).toHaveBeenCalledOnce();

      if (changeScope) await harness.rerender({ executionEnvironmentId: 'prod' });
      await act(async () => acknowledge());

      expect(harness.text('run-submission-message')).toBe('');
      if (changeScope) {
        expect(harness.onRunStarted).not.toHaveBeenCalled();
        expect(harness.shellFeedback.success).not.toHaveBeenCalled();
      } else {
        expect(harness.onRunStarted).toHaveBeenCalledWith('run-pending');
      }
    }
  );

  it.each([false, true])('navigates once with drawer visibility still %s', async (visible) => {
    const layout = useUiLayoutStore.getState();
    try {
      layout.showBottomDrawer(319);
      if (!visible) layout.hideBottomDrawer();
      const started = await renderRunStartHarness();
      harness = started.harness;
      await harness.clickStartRun();
      expect(harness.onRunStarted).toHaveBeenCalledOnce();
      expect(useUiLayoutStore.getState()).toMatchObject({
        bottomDrawerVisible: visible,
        bottomDrawerHeight: 319,
      });
    } finally {
      useUiLayoutStore.setState(layout);
    }
  });
});
