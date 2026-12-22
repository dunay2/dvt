// @vitest-environment jsdom
/** Inspecting the terminal card must change the target of Data without executing it. */
import { act } from 'react';
import { describe, expect, it, type Mock, vi } from 'vitest';
import { CanvasRelationalTreeWorkbench } from './CanvasRelationalTreeWorkbench';
import {
  container,
  COPY,
  root,
  setupWorkbenchTest,
} from './CanvasRelationalTreeWorkbench.test-support';
import { occurrenceGraph } from './relational-source-occurrence/occurrence.test.fixtures';
import { disconnectWorkbenchOutput } from './CanvasRelationalTreeWorkbench.gestures.test-support';

const output = '[data-slot="canvas-relational-tree-output-open"]';
const operation = '[data-slot="canvas-relational-tree-node"]';
const source = operation + '[data-operator="read"]';
const join = operation + '[data-operator="join"]';
const inspector = '[data-slot="canvas-model-output-inspector"]';

async function click(selector: string): Promise<void> {
  const button = container.querySelector<HTMLElement>(selector);
  expect(button, selector).not.toBeNull();
  await act(async () => button!.click());
}

type PreviewTarget = Readonly<{
  target: () => string | undefined;
  relation: (selector: string) => string | undefined;
  previewTransformRows: Mock;
  onApplyNodeDraft: Mock;
  dataHost: HTMLDivElement;
}>;

async function renderModel(editable: boolean): Promise<PreviewTarget> {
  const graph = occurrenceGraph();
  const dataHost = document.createElement('div');
  const previewTransformRows = vi.fn();
  const onApplyNodeDraft = vi.fn(() => ({ outcome: 'no_changes' as const }));
  await act(async () =>
    root.render(
      <CanvasRelationalTreeWorkbench
        transformNode={graph.targetNode}
        nodes={graph.nodes}
        edges={graph.edges}
        copy={COPY}
        authoring={{ canEditNode: editable, onApplyNodeDraft }}
        preview={{ canvasId: 'flow', dataHost, query: { previewTransformRows } }}
      />
    )
  );
  const relation = (selector: string): string | undefined =>
    container.querySelector<HTMLElement>(selector)!.dataset.relationId;
  const target = (): string | undefined =>
    dataHost.querySelector<HTMLElement>('[data-slot="canvas-operation-data-selection"]')?.dataset
      .relationId;
  return { target, relation, previewTransformRows, onApplyNodeDraft, dataHost };
}

describe('Model terminal selection', () => {
  setupWorkbenchTest();

  it.each([true, false])(
    'selects the final operation and returns to a source, editable %s',
    async (editable) => {
      const model = await renderModel(editable);
      await click(source);
      expect(model.target()).toBe(model.relation(source));
      await click(output);
      expect(container.querySelector(inspector)).not.toBeNull();
      expect(model.target()).toBe(model.relation(join));
      expect(container.querySelector(join)?.getAttribute('aria-selected')).toBe('true');
      await click(source);
      expect(model.target()).toBe(model.relation(source));
      expect(container.querySelector(inspector)).toBeNull();
      expect(model.previewTransformRows).not.toHaveBeenCalled();
      expect(model.onApplyNodeDraft).not.toHaveBeenCalled();
    }
  );

  it('withdraws the previous selection when the draft output has been disconnected', async () => {
    const model = await renderModel(true);
    await disconnectWorkbenchOutput(container);
    await click(source);
    await click(output);
    expect(model.target()).toBeUndefined();
    expect(
      model.dataHost.querySelector('[data-slot="canvas-selected-operation-sample"]')
    ).toBeNull();
    expect(model.previewTransformRows).not.toHaveBeenCalled();
    expect(model.onApplyNodeDraft).not.toHaveBeenCalled();
  });
});
