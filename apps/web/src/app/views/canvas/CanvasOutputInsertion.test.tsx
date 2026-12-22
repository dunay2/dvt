// @vitest-environment jsdom
/** An occupied output stays connected until a configured local substitution is accepted. */
import { act } from 'react';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { graphJoin, graphModel } from './canvasRelationGraph.test-support';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';
import { applyCanvasInspectorNodeDraft } from './canvasInspectorAuthoringModel';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';
import { decodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { fireEvent, within } from '@testing-library/dom';
import { describe, expect, it, vi } from 'vitest';
import {
  container,
  setupWorkbenchTest,
  sourceNode,
} from './CanvasRelationalTreeWorkbench.test-support';
import {
  projectionTarget,
  renderOperationWorkbench,
} from './CanvasRelationalTreeWorkbench.operation-drag.test-support';

function slot(name: string): HTMLElement {
  const target = document.body.querySelector<HTMLElement>('[data-slot="' + name + '"]');
  if (!target) throw new Error('Missing ' + name);
  return target;
}
function producer(): string | undefined {
  return slot('canvas-relational-output-edge-action').dataset.insertProducer;
}

async function start(): Promise<ReturnType<typeof vi.fn>> {
  const source = sourceNode('customers', 'customers', 'customer_id');
  const apply = vi.fn(() => ({ outcome: 'no_changes' as const }));
  await renderOperationWorkbench(projectionTarget(source), [source], apply);
  const edit = container.querySelector('[data-slot="canvas-relational-edit"]');
  if (edit) await act(async () => fireEvent.click(edit));
  return apply;
}

async function configure(kind: string): Promise<ReturnType<typeof within>> {
  const line = slot('canvas-relational-output-edge-action');
  await act(async () => fireEvent.contextMenu(line));
  await act(async () => fireEvent.click(slot('canvas-insert-connection')));
  const dialog = within(slot('canvas-insert-confirm'));
  const choice = dialog.getByLabelText('Insert operation');
  expect(Array.from((choice as HTMLSelectElement).options, (o) => o.value).sort()).toEqual([
    'aggregate',
    'fetch',
    'field_transform',
    'filter',
    'sort',
    'window',
  ]);
  await act(async () => fireEvent.change(choice, { target: { value: kind } }));
  return dialog;
}

describe('inserting on a connected output', () => {
  setupWorkbenchTest();
  it('retains a filter added to the left JOIN input after configuring Aggregate and Window', async () => {
    const join = graphJoin();
    const target = graphModel(join.document);
    join.session.dispose();
    const apply = vi.fn((_id: string, _draft: CanvasInspectorNodeDraft) => ({
      outcome: 'no_changes' as const,
    }));
    await renderOperationWorkbench(target, join.sources, apply);
    const edit = container.querySelector('[data-slot="canvas-relational-edit"]');
    if (edit) await act(async () => fireEvent.click(edit));
    for (const kind of ['aggregate', 'window']) {
      const ui = await configure(kind);
      await act(async () => fireEvent.click(ui.getByRole('button', { name: 'Done' })));
    }
    const root = producer();
    const left = slot('canvas-relational-edge-action');
    await act(async () => fireEvent.contextMenu(left));
    await act(async () => fireEvent.click(slot('canvas-insert-connection')));
    const dialog = within(slot('canvas-insert-confirm'));
    await act(async () =>
      fireEvent.change(dialog.getByRole('textbox'), { target: { value: 'active' } })
    );
    await act(async () => fireEvent.click(dialog.getByRole('button', { name: 'Done' })));
    expect(container.querySelector('[data-operator="filter"]')).toBeTruthy();
    expect(producer()).toBe(root);
    await act(async () => fireEvent.click(slot('canvas-relational-tree-apply')));
    const saved = applyCanvasInspectorNodeDraft(target, apply.mock.calls[0]![1]);
    const plan = decodeDvtSubstraitSemanticDocument(
      readDvtTransformAuthoringAuthority(saved)!.semanticDocument
    );
    const { index } = deriveSubstraitSchemas(plan);
    expect(index.rootId).toBe(root);
    expect(index.postorder.map((id) => index.relations.get(id)!.relation.relType.case)).toEqual([
      'read',
      'filter',
      'read',
      'join',
      'aggregate',
      'project',
    ]);
  });
  it('uses the same dialog from the focusable edge point, preserving Output on Escape', async () => {
    const apply = await start();
    const previous = producer();
    const point = slot('canvas-insert-point');
    expect(point.getAttribute('aria-label')).toBe('Insert operation');
    await act(async () => fireEvent.keyDown(point, { key: 'Enter' }));
    expect(slot('canvas-insert-confirm').textContent).toContain('Transform');
    await act(async () => fireEvent.keyDown(document, { key: 'Escape' }));
    expect(document.querySelector('[data-slot="canvas-insert-confirm"]')).toBeNull();
    expect(producer()).toBe(previous);
    expect(apply).not.toHaveBeenCalled();
  });
  it('initializes a transform on the exact producer and supports undo', async () => {
    const apply = await start();
    const initial = producer();
    const dialog = await configure('field_transform');
    await act(async () => fireEvent.click(dialog.getByRole('button', { name: 'Insert' })));
    expect(producer()).not.toBe(initial);
    expect(slot('canvas-relational-tree-apply').hasAttribute('disabled')).toBe(false);
    await act(async () => fireEvent.click(slot('canvas-insert-undo')));
    expect(producer()).toBe(initial);
    expect(apply).not.toHaveBeenCalled();
  });
  it.each(['aggregate', 'window'])(
    'can cancel the %s form without creating a dangling card',
    async (kind) => {
      const apply = await start();
      const previous = producer();
      expect(previous).toBeTruthy();
      const ui = await configure(kind);
      expect(ui.getByRole('button', { name: 'Done' })).toBeTruthy();
      expect(producer()).toBe(previous);
      await act(async () => fireEvent.click(ui.getByRole('button', { name: 'Cancel' })));
      expect(producer()).toBe(previous);
      expect(document.querySelector('[data-slot="canvas-insert-undo"]')).toBeNull();
      expect(apply).not.toHaveBeenCalled();
    }
  );
  it('uses the accepted aggregate as the next window input, then undoes just the window', async () => {
    const apply = await start();
    const initial = producer();
    const group = await configure('aggregate');
    await act(async () =>
      fireEvent.change(group.getByRole('textbox'), { target: { value: 'group_count' } })
    );
    await act(async () => fireEvent.click(group.getByRole('button', { name: 'Done' })));
    const aggregate = producer();
    expect(aggregate).toBeTruthy();
    expect(aggregate).not.toBe(initial);
    const win = await configure('window');
    expect(win.getByLabelText('ORDER BY').textContent).toContain('group_count');
    expect(producer()).toBe(aggregate);
    await act(async () => fireEvent.click(win.getByRole('button', { name: 'Done' })));
    expect(producer()).not.toBe(aggregate);
    expect(slot('canvas-relational-tree-apply').hasAttribute('disabled')).toBe(false);
    await act(async () => fireEvent.click(slot('canvas-insert-undo')));
    expect(producer()).toBe(aggregate);
    expect(apply).not.toHaveBeenCalled();
  });
});
