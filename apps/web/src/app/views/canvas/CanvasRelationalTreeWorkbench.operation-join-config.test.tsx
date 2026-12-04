// @vitest-environment jsdom
/** Connecting both JOIN inputs produces one configured semantic operation. */
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  container,
  setupWorkbenchTest,
  sourceNode,
  transformNode,
  edge,
} from './CanvasRelationalTreeWorkbench.test-support';
import {
  disconnectWorkbenchOutput,
  dragWorkbenchOperation,
} from './CanvasRelationalTreeWorkbench.gestures.test-support';
import {
  canonicalOutputPort,
  dragElement,
  instantiateSource,
  pendingSourceOutputPorts,
  projectionTarget,
  renderOperationWorkbench,
  stagedOperation,
} from './CanvasRelationalTreeWorkbench.operation-drag.test-support';
import { resolveCanvasDvtCompositionInputs } from './canvasDvtCompositionInputCatalog';
import { createPendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import { configureCanvasStagedComposition } from './canvasStagedCompositionConfiguration';
import { createCanvasRelationalAuthoringDraft } from './canvasRelationalAuthoringDraft';
import { fireEvent, getByRole } from '@testing-library/dom';

vi.mock('../../components/monaco/MonacoCodeEditor', async () => ({
  MonacoCodeEditor: (await import('./formulaMonaco.test-support')).FormulaMonacoTestSurface,
}));
vi.mock('./canvasFormulaMonaco', () => ({ configureFormulaEditor: () => () => undefined }));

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

async function inspectBlockedFieldChoice(inspector: HTMLElement): Promise<void> {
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
}

describe('Canvas relational-tree JOIN configuration', () => {
  setupWorkbenchTest();

  it('explains the mismatched fields on reopening an unfinished model and accepts a compatible replacement', async () => {
    const client = sourceNode('client', 'client');
    const lines = sourceNode('demo_sales_lines', 'demo_sales_lines');
    lines.metadata = { ...lines.metadata, columns: [{ name: 'customer_id', type: 'integer' }] };
    const replacement = sourceNode('another_client', 'another_client');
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
    const join = (): HTMLElement => stagedOperation('join');
    const warning = '[data-slot="canvas-relational-join-diagnostic"]';
    const button = join().closest('li')!.querySelector<HTMLButtonElement>(warning)!;
    expect(container.querySelectorAll(warning)).toHaveLength(1);
    expect(button.getAttribute('aria-label')).toBe('Show JOIN problem');
    await act(async () => {
      button.focus();
      button.click();
    });
    const inspector = container.querySelector<HTMLElement>(
      '[data-slot="canvas-staged-operation-inspector"]'
    )!;
    const diagnostic = inspector.querySelector('[data-slot="canvas-staged-join-diagnostic"]');
    await vi.waitFor(() => expect(document.activeElement).toBe(diagnostic));
    expect(inspector.textContent).toContain(
      'The editor found no comparable columns in these inputs.'
    );
    expect(inspector.textContent).toContain('connect a different input with a compatible key');
    expect(inspector.textContent).toContain('You can save the draft with this JOIN still pending.');
    expect(inspector.textContent).toContain('demo_sales_lines');
    expect(inspector.textContent).toContain('integer');
    expect(inspector.textContent).toContain('client');
    expect(inspector.textContent).toContain('text');
    await inspectBlockedFieldChoice(inspector);
    await inspectPendingJoinFormula(inspector);
    const disconnect = inspector.querySelector<HTMLButtonElement>(
      '[data-port="0"] [data-slot="canvas-staged-join-disconnect"]'
    )!;
    expect(disconnect.getAttribute('aria-label')).toBe('Disconnect left input');
    await act(async () => disconnect.click());
    expect(inspector.textContent).toContain(
      'Connect another card’s output port to the missing JOIN input.'
    );
    expect(
      join()
        .querySelector('[data-slot="canvas-relational-input-port"]')
        ?.getAttribute('data-connected')
    ).not.toBe('true');
    await dragElement(
      pendingSourceOutputPorts()[2]!,
      join().querySelector<HTMLElement>('[data-slot="canvas-relational-input-port"]')!
    );
    expect(
      container.querySelector('[data-slot="dvt-substrait-join-predicate-editors"]')
    ).not.toBeNull();
    expect(container.querySelector(warning)).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it('Cancel restores the saved pending JOIN and its retained condition without writing', async () => {
    const sources = [sourceNode('customers', 'customers'), sourceNode('orders', 'orders')];
    const model = transformNode();
    const inputs = resolveCanvasDvtCompositionInputs({
      targetNodeId: model.id,
      nodes: [...sources, model],
      edges: sources.map((source) => edge(source.id)),
    });
    const [left, previousRight, right] = [inputs[0]!, inputs[0]!, inputs[1]!].map(
      createPendingSourceOccurrence
    );
    const previous = configureCanvasStagedComposition(
      {
        id: 'pending-operation:retained-join',
        operation: 'inner_join',
        inputs: [left!.read.binding.relationId, previousRight!.read.binding.relationId],
      },
      inputs,
      [left!, previousRight!],
      []
    );
    const draft = createCanvasRelationalAuthoringDraft({
      sources: [left!, right!],
      operations: [
        {
          id: previous.id,
          operation: 'inner_join',
          inputs: [left!.read.binding.relationId, right!.read.binding.relationId],
          configurationDocument: previous.semanticDocument!,
        },
      ],
      outputRelationId: previous.id,
      positions: new Map(),
    });
    const target = { ...model, metadata: { ...model.metadata, relationalAuthoringDraft: draft } };
    const before = JSON.stringify(target);
    const apply = vi.fn(() => ({ outcome: 'no_changes' as const }));
    await renderOperationWorkbench(target, sources, apply);
    await act(async () =>
      stagedOperation('join').querySelector<HTMLButtonElement>('[data-operator="join"]')!.click()
    );
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[data-slot="canvas-staged-operation-reconfigure"]')!
        .click()
    );
    await act(async () => getByRole(container, 'button', { name: 'Compare columns' }).click());
    expect(
      container.querySelector('[data-slot="dvt-substrait-join-predicate-editors"]')
    ).not.toBeNull();
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[data-slot="canvas-relational-tree-cancel"]')!
        .click()
    );
    expect(container.querySelectorAll('[data-pending-operation="true"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-pending="true"][data-operator="read"]')).toHaveLength(
      2
    );
    expect(apply).not.toHaveBeenCalled();
    expect(JSON.stringify(target)).toBe(before);
  });

  it('configures a staged JOIN after both producers are connected', async () => {
    const customers = sourceNode('customers', 'customers');
    const orders = sourceNode('orders', 'orders');
    const apply = vi.fn(() => ({ outcome: 'no_changes' as const }));
    await renderOperationWorkbench(projectionTarget(customers), [customers, orders], apply);

    await dragWorkbenchOperation('inner-join');
    await instantiateSource('orders');
    const operation = stagedOperation('join');
    const [left, right] = Array.from(
      operation.querySelectorAll<HTMLElement>('[data-slot="canvas-relational-input-port"]')
    );
    await dragElement(pendingSourceOutputPorts()[0]!, right!);
    await disconnectWorkbenchOutput(container);
    await dragElement(canonicalOutputPort(), left!);

    expect(container.querySelectorAll('[data-slot="canvas-relational-pending-edge"]')).toHaveLength(
      2
    );
    expect(
      container.querySelector('[data-slot="canvas-relational-tree-append-join-input"]')
    ).toBeNull();
    expect(container.querySelectorAll('[data-pending="true"][data-operator="read"]')).toHaveLength(
      0
    );
    expect(apply).not.toHaveBeenCalled();
  });
});
