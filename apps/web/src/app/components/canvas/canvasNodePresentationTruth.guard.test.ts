import { describe, expect, it } from 'vitest';

import { isCanvasNodePresentationTruth } from './canvasNodePresentationTruth.contract';

const pending = {
  columns: { state: 'pending', visibleCount: 0, visibleProvenance: 'none' },
  code: { kind: 'unavailable' },
};

describe('rechecking Model inputs in card presentation', () => {
  it('admits a pending card with or without a recheck notice', () => {
    expect(isCanvasNodePresentationTruth(pending)).toBe(true);
    expect(isCanvasNodePresentationTruth({ ...pending, recheckingModelInputs: true })).toBe(true);
  });

  it.each([false, null, undefined, 'true'])('rejects an explicit non-true notice %j', (flag) => {
    expect(isCanvasNodePresentationTruth({ ...pending, recheckingModelInputs: flag })).toBe(false);
  });

  it('rejects a recheck notice after columns or composition are known', () => {
    expect(
      isCanvasNodePresentationTruth({
        ...pending,
        recheckingModelInputs: true,
        columns: { ...pending.columns, state: 'ready' },
      })
    ).toBe(false);
    expect(
      isCanvasNodePresentationTruth({
        ...pending,
        recheckingModelInputs: true,
        relationalComposition: { state: 'single-input', connectedInputCount: 1 },
      })
    ).toBe(false);
  });
});
