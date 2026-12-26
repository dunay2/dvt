import { KNOWN_STEP_KINDS } from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import type { PlanViewModel } from '../../types/plans';
import {
  matchesFlowPlan,
  collectPlanSelection,
  collectPreviewSelection,
} from './canvasRunSelection';

describe('canvas run selection', () => {
  it('uses the selected preview scope when nodes are selected', () => {
    expect(collectPreviewSelection(['node-a', 'node-b'], ['node-a', 'node-b', 'node-c'])).toEqual({
      mode: 'explicit',
      nodeIds: ['node-a', 'node-b'],
    });
  });

  it('uses the workspace scope when preview selection is empty', () => {
    expect(collectPreviewSelection([], ['node-a', 'node-b'])).toEqual({
      mode: 'explicit',
      nodeIds: ['node-a', 'node-b'],
    });
  });

  it('deduplicates persisted plan nodes before starting a run', () => {
    const plan = {
      steps: [{ nodes: ['node-a', 'node-b', 'node-a'] }, { nodes: ['node-b', 'node-c'] }],
    } as PlanViewModel;

    expect(collectPlanSelection(plan)).toEqual({
      mode: 'explicit',
      nodeIds: ['node-a', 'node-b', 'node-c'],
    });
  });
  it.each([
    [['a', 'b', 'c'], 'canvas', true],
    [['c', 'a', 'b'], 'canvas', true],
    [['a', 'b'], 'canvas', false],
    [['a', 'b', 'b'], 'canvas', false],
    [['a', 'b', 'x'], 'canvas', false],
    [['a', 'b', 'c'], 'another', false],
  ] as const)(
    'checks the exact stored step set %j on %s before starting',
    (steps, canvasId, expected) => {
      const ids = ['a', 'b', 'c'];
      const plan = {
        preview: { provenance: { kind: 'dvt-protected-workspace-graph', canvasId } },
        steps: steps.map((id) => ({
          id,
          nodes: [id],
          policies: { concurrency: 2 },
          type: KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD,
        })),
      } as PlanViewModel;
      expect(matchesFlowPlan(plan, 'canvas', ids, 2)).toBe(expected);
      expect(matchesFlowPlan(plan, 'canvas', ids, 1)).toBe(false);
      if (expected)
        expect(collectPlanSelection(plan)).toEqual({ mode: 'explicit', nodeIds: [...steps] });
      const invalid = {
        ...plan,
        steps: plan.steps.map((step) => ({ ...step, nodes: ['unrelated'] })),
      };
      expect(matchesFlowPlan(invalid, 'canvas', ids, 2)).toBe(false);
    }
  );
});
