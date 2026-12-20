// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { describe, it, expect, vi } from 'vitest';

import { CanvasExperimentError } from '../../../ports/canvasPostgresExperiment';
import { root, setupWorkbenchTest } from '../CanvasRelationalTreeWorkbench.test-support';
import type { ExperimentActions } from './bindExperiments';
import { CanvasPostgresExperiment } from './CanvasPostgresExperiment';

function mount(actions: ExperimentActions): void {
  act(() => root.render(<CanvasPostgresExperiment actions={actions} language="es" />));
}

function slot(name: string): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>(
    '[data-slot="canvas-experiment-' + name + '"]'
  );
  if (!button) throw new Error('Missing ' + name);
  return button;
}

async function click(name: string): Promise<void> {
  await act(async () => slot(name).click());
}

const empty = { experiments: [], volumes: [] };
describe('Measured Preview', () => {
  setupWorkbenchTest();
  it('only reads history on open, validates limit and target and replays the same intent', async () => {
    const actions = {
      list: vi.fn().mockResolvedValue(empty),
      measure: vi.fn().mockRejectedValueOnce(new Error('lost')).mockResolvedValue(undefined),
    };
    mount(actions);
    expect(actions.list).not.toHaveBeenCalled();
    await click('open');
    expect(actions.list).toHaveBeenCalledTimes(1);
    expect(slot('dialog').textContent).toContain('EXPLAIN ANALYZE');
    expect(actions.measure).not.toHaveBeenCalled();
    act(() => fireEvent.change(slot('limit'), { target: { value: '0' } }));
    expect(slot('execute').disabled).toBe(true);
    act(() => fireEvent.change(slot('limit'), { target: { value: '10' } }));
    act(() => fireEvent.change(slot('volume'), { target: { value: '200' } }));
    await click('execute');
    expect(slot('dialog').textContent).not.toContain('lost');
    expect(actions.measure).toHaveBeenCalledWith({
      limit: 10,
      targetVolume: 200,
      requestId: expect.any(String),
    });
    await click('retry');
    expect(actions.measure.mock.calls[0]).toEqual(actions.measure.mock.calls[1]);
    expect(actions.list).toHaveBeenCalledTimes(2);
  });
  it('does not resubmit a confirmed command when the next history read fails', async () => {
    const actions = {
      list: vi
        .fn()
        .mockResolvedValueOnce(empty)
        .mockRejectedValueOnce(new Error('gone'))
        .mockResolvedValue(empty),
      measure: vi.fn().mockResolvedValue(undefined),
    };
    mount(actions);
    await click('open');
    act(() => fireEvent.change(slot('limit'), { target: { value: '51' } }));
    expect(slot('execute').disabled).toBe(true);
    act(() => fireEvent.change(slot('limit'), { target: { value: '50' } }));
    act(() => fireEvent.change(slot('volume'), { target: { value: '-1' } }));
    expect(slot('execute').disabled).toBe(true);
    act(() => fireEvent.change(slot('volume'), { target: { value: '' } }));
    await act(async () => {
      slot('execute').click();
      slot('execute').click();
    });
    expect(actions.measure).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-slot="canvas-experiment-retry"]')).toBeNull();
    await click('refresh');
    expect(actions.list).toHaveBeenCalledTimes(3);
    expect(actions.measure).toHaveBeenCalledTimes(1);
  });

  it('offers no execution for a denied or incompatible JOIN', async () => {
    const actions = {
      list: vi.fn().mockRejectedValue(new CanvasExperimentError('unsupported')),
      measure: vi.fn(),
    };
    mount(actions);
    await click('open');
    expect(slot('dialog').textContent).toContain('JOIN');
    expect(slot('execute').disabled).toBe(true);
    expect(actions.measure).not.toHaveBeenCalled();
  });
  it('drops the previous experiment when a semantic tab changes', async () => {
    mount({ list: vi.fn().mockResolvedValue(empty), measure: vi.fn() });
    await click('open');
    mount({ list: vi.fn().mockResolvedValue(empty), measure: vi.fn() });
    expect(document.querySelector('[data-slot="canvas-experiment-dialog"]')).toBeNull();
  });
});
