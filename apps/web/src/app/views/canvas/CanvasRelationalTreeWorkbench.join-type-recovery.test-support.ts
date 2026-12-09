/** Exercise the editor and conversion controls for a saved JOIN with mismatched input types. */
import { fireEvent, getByRole } from '@testing-library/dom';
import { act } from 'react';
import { expect, vi } from 'vitest';

import { renderOperationWorkbench } from './CanvasRelationalTreeWorkbench.operation-drag.test-support';
import { edge, sourceNode, transformNode } from './CanvasRelationalTreeWorkbench.test-support';
import { resolveCanvasDvtCompositionInputs } from './canvasDvtCompositionInputCatalog';
import { createCanvasRelationalAuthoringDraft } from './canvasRelationalAuthoringDraft';
import { createPendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';

export async function reopenJoinWithMismatchedTypes() {
  const client = sourceNode('client', 'client');
  const lines = sourceNode('demo_sales_lines', 'demo_sales_lines', 'customer_id', 'integer');
  const replacement = sourceNode('another_client', 'another_client', 'client_id');
  const sources = [lines, client, replacement];
  const model = transformNode();
  const inputs = resolveCanvasDvtCompositionInputs({
    targetNodeId: model.id,
    nodes: [...sources, model],
    edges: sources.map((node) => edge(node.id)),
  });
  const reads = inputs.map(createPendingSourceOccurrence);
  const joinId = 'pending-operation:incomplete-join';
  const draft = createCanvasRelationalAuthoringDraft({
    sources: reads,
    operations: [
      {
        id: joinId,
        operation: 'inner_join',
        inputs: reads.slice(0, 2).map((read) => read.read.binding.relationId),
      },
    ],
    outputRelationId: joinId,
    positions: new Map(),
  });
  const save = vi.fn(() => ({ outcome: 'no_changes' as const }));
  await renderOperationWorkbench(
    { ...model, metadata: { relationalAuthoringDraft: draft } },
    sources,
    save
  );
  return save;
}

async function inspectPendingJoinFormula(inspector: HTMLElement): Promise<void> {
  const open = inspector.querySelector<HTMLButtonElement>(
    '[data-slot="join-predicate-formula-open"]'
  );
  expect(open?.disabled).toBe(false);
  await act(async () => open!.click());
  const form = inspector.querySelector<HTMLFormElement>('[data-slot="join-predicate-formula"]')!;
  const fields = [...form.querySelectorAll('[data-slot="formula-operand"] > span')];
  expect(fields.map(({ textContent }) => textContent)).toEqual(
    expect.arrayContaining(['L.customer_id', 'R.client_id'])
  );
  const editor = form.querySelector('textarea')!;
  const save = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  expect(save.disabled).toBe(true);
  await act(async () =>
    fireEvent.change(editor, { target: { value: '"L.customer_id" = "R.client_id"' } })
  );
  expect(save.disabled).toBe(true);
  await act(async () =>
    fireEvent.change(editor, { target: { value: 'UPPER("R.client_id") = \'C-001\'' } })
  );
  expect(save.disabled).toBe(false);
  await act(async () => getByRole(form, 'button', { name: 'Cancel' }).click());
  expect(inspector.querySelector('[data-slot="join-predicate-formula"]')).toBeNull();
}

export async function inspectBlockedFieldChoice(inspector: HTMLElement): Promise<void> {
  const configure = inspector.querySelector<HTMLButtonElement>(
    '[data-slot="canvas-staged-operation-reconfigure"]'
  )!;
  const input = inspector.querySelector('[data-slot="canvas-staged-operation-input-property"]')!;
  expect(configure.compareDocumentPosition(input)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(configure.disabled).toBe(false);
  expect(configure.getAttribute('aria-expanded')).toBe('false');
  expect(inspector.querySelector('[data-slot="join-predicate-formula-open"]')).toBeNull();
  await act(async () => configure.click());
  expect(configure.getAttribute('aria-expanded')).toBe('true');
  const compare = inspector.querySelector<HTMLElement>(
    '[data-slot="canvas-pending-join-compare-columns"]'
  )!;
  await act(async () => compare.click());
  const left = getByRole(inspector, 'button', { name: /customer_id.*integer/ });
  const right = getByRole(inspector, 'button', { name: /client_id.*text/ });
  await act(async () => left.click());
  await act(async () => right.click());
  expect(inspector.textContent).toContain(
    'customer_id (integer) and client_id (text) cannot be compared in this JOIN.'
  );
  expect(getByRole(inspector, 'button', { name: 'Convert L to text' })).toBeDefined();
  await act(async () => getByRole(inspector, 'button', { name: 'Convert R to integer' }).click());
  const form = inspector.querySelector<HTMLFormElement>('[data-slot="join-predicate-formula"]')!;
  expect(form.querySelector('textarea')?.value).toBe(
    '"L.customer_id" = CAST("R.client_id" AS integer)'
  );
  await vi.waitFor(() =>
    expect(form.querySelector('[data-slot="join-predicate-sql-preview"]')?.textContent).toMatch(
      /client_id.*(?:integer|int4)/i
    )
  );
  expect(form.textContent).toContain('outside the target range will fail at execution');
  await act(async () => getByRole(form, 'button', { name: 'Cancel' }).click());
  await inspectPendingJoinFormula(inspector);
}
