// @vitest-environment jsdom
/** Owned concern: relational workbench apply behavior. */
import { act, createRef, type RefObject } from 'react';
import { fireEvent } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';
import type { CanvasRelationalTreeWorkbenchHandle } from './CanvasRelationalTreeWorkbench';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';
import { applyCanvasInspectorNodeDraft } from './canvasInspectorAuthoringModel';
import {
  setupWorkbenchTest,
  sourceNode,
  transformNode,
  container,
} from './CanvasRelationalTreeWorkbench.test-support';
import {
  connectStagedWorkbenchBinaryOperation,
  connectWorkbenchOutput,
  instantiateWorkbenchSource,
  stageWorkbenchOperation,
} from './CanvasRelationalTreeWorkbench.gestures.test-support';
import { renderOperationWorkbench } from './CanvasRelationalTreeWorkbench.operation-drag.test-support';
import type { CanonicalNode } from '../../types/canonical';

type MountedModel = {
  transform: CanonicalNode;
  workbench: RefObject<CanvasRelationalTreeWorkbenchHandle>;
  applied: CanvasInspectorNodeDraft[];
  render: (node: CanonicalNode, rejected?: boolean) => Promise<void>;
};

function slot(name: string, host: ParentNode = container): HTMLElement | null {
  return host.querySelector<HTMLElement>(`[data-slot="${name}"]`);
}

function visibleInspector(): HTMLElement | null {
  return container.querySelector<HTMLElement>('[data-canvas-inspector="true"]:not([hidden])');
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click());
}

function mountModel(): MountedModel {
  const customers = sourceNode('customers', 'customers', 'customer_id');
  const orders = sourceNode('orders', 'orders', 'customer_id');
  const transform = transformNode();
  const workbench = createRef<CanvasRelationalTreeWorkbenchHandle>();
  const applied: CanvasInspectorNodeDraft[] = [];
  const render = (target: CanonicalNode, rejected = false): Promise<void> =>
    renderOperationWorkbench(
      target,
      [customers, orders],
      (_nodeId, draft) => {
        applied.push(draft);
        return rejected
          ? { outcome: 'rejected', reason: 'node_unavailable' }
          : { outcome: 'no_changes' };
      },
      workbench
    );
  return { transform, workbench, applied, render };
}

async function stageJoin(): Promise<HTMLElement> {
  const sources = Array.from(
    container.querySelectorAll<HTMLButtonElement>('[data-slot="canvas-relational-tree-source"]')
  );
  expect(sources.every((button) => !button.disabled)).toBe(true);
  expect(sources.every((button) => button.draggable)).toBe(true);
  expect(slot('canvas-relational-tree-authoring')).toBeNull();
  expect(slot('canvas-relational-tree-block-canvas')).not.toBeNull();
  expect(slot('canvas-relational-tree-operation-shelf')).not.toBeNull();
  expect(slot('canvas-relational-tree-operation-panel')).toBeNull();
  expect(slot('canvas-relational-tree-input-slot')).toBeNull();
  for (const source of sources) await instantiateWorkbenchSource(source);
  await stageWorkbenchOperation('inner-join');
  const cards = Array.from(
    container.querySelectorAll<HTMLElement>('[data-pending-operation="true"]')
  );
  return cards.find((card) => card.querySelector('[data-operator="join"]') != null)!;
}

async function inspectJoinAndSource(joinCard: HTMLElement): Promise<void> {
  await click(joinCard);
  expect(slot('canvas-staged-operation-inspector')).not.toBeNull();
  await click(container.querySelector<HTMLElement>('[data-pending="true"][data-operator="read"]')!);
  const inspector = visibleInspector()!;
  await click(slot('canvas-relational-edit', inspector)!);
  await click(slot('canvas-operation-properties-tab', inspector)!);
  expect(slot('source-occurrence-alias')).not.toBeNull();
  expect(slot('canvas-staged-operation-inspector')).toBeNull();
  await click(joinCard);
  expect(slot('canvas-staged-operation-inspector')).not.toBeNull();
}

async function connectJoin(join: HTMLElement): Promise<void> {
  await connectStagedWorkbenchBinaryOperation();
  expect(slot('canvas-relational-tree-join-type')).not.toBeNull();
  expect(slot('dvt-substrait-join-predicate-editors')).not.toBeNull();
  expect(slot('semantic-workbench-join-condition-row')).not.toBeNull();
  await connectWorkbenchOutput(container, slot('canvas-relational-output-port', join)!);
  const cards = Array.from(
    container.querySelectorAll<HTMLElement>('[data-slot="canvas-relational-tree-node"]')
  );
  expect(cards).toHaveLength(3);
  expect(
    cards.every(
      (card) => card.closest('li')?.querySelector('[data-slot="canvas-node-execute"]') != null
    )
  ).toBe(true);
}

function expectSavedInspector(closeInspector: boolean, joinCard: HTMLElement): void {
  const inspector = visibleInspector();
  if (closeInspector) {
    expect(inspector).toBeNull();
    return;
  }
  expect(inspector).not.toBeNull();
  expect(inspector!.hidden).toBe(false);
  expect(inspector!.dataset.relationId).toBe(joinCard.dataset.relationId);
  expect(slot('canvas-operation-output-tab', inspector!)?.getAttribute('aria-selected')).toBe(
    'true'
  );
}

async function reopenSavedModel(
  model: MountedModel,
  closeInspector: boolean,
  joinCard: HTMLElement
): Promise<void> {
  const draft = model.applied[0]!;
  const saved = draft.relationalAuthoringDraft;
  expect(saved).toEqual({
    version: 'v1',
    sources: [],
    operations: [],
    positions: expect.any(Object),
  });
  expect(Object.keys(saved!.positions).length).toBeGreaterThan(0);
  await model.render(applyCanvasInspectorNodeDraft(model.transform, draft));
  expect(model.workbench.current).toMatchObject({ hasUnappliedChanges: false, canApply: false });
  expect(slot('canvas-relational-tree-inspection')).not.toBeNull();
  expect(container.querySelectorAll('[data-pending="true"]')).toHaveLength(0);
  expect(container.querySelectorAll('[data-operator="join"]')).toHaveLength(1);
  expectSavedInspector(closeInspector, joinCard);
  const sources = Array.from(
    container.querySelectorAll<HTMLElement>('[data-slot="canvas-relational-tree-source"]')
  );
  expect(sources.every((source) => source.title.includes('Participating'))).toBe(true);
  expect(model.applied).toHaveLength(1);
}

describe('Canvas relational-tree Workbench apply', () => {
  setupWorkbenchTest();
  it.each([
    { action: 'cancel', closeInspector: false, rejected: false },
    { action: 'apply', closeInspector: false, rejected: false },
    { action: 'apply', closeInspector: true, rejected: false },
    { action: 'apply', closeInspector: false, rejected: true },
  ] as const)(
    'authors centrally on $action (closed: $closeInspector, rejected: $rejected)',
    async ({ action, closeInspector, rejected }) => {
      const model = mountModel();
      await model.render(model.transform, rejected);
      const join = await stageJoin();
      const card = slot('canvas-relational-tree-node', join)!;
      await inspectJoinAndSource(card);
      await connectJoin(join);
      const inspector = visibleInspector()!;
      await act(async () =>
        fireEvent.mouseDown(slot('canvas-operation-output-tab', inspector)!, { button: 0 })
      );
      if (closeInspector) await click(slot('canvas-relational-collapse', inspector)!);
      const button = container.querySelector<HTMLButtonElement>(
        `[data-slot="canvas-relational-tree-${action}"]`
      )!;
      if (action === 'apply') {
        expect(model.workbench.current).toMatchObject({
          hasUnappliedChanges: true,
          canApply: true,
        });
        expect(button.disabled).toBe(false);
      }
      await click(button);
      if (action === 'cancel') {
        expect(model.applied).toHaveLength(0);
        expect(container.querySelectorAll('[data-operator="read"]')).toHaveLength(0);
        expect(slot('canvas-relational-tree-output')).not.toBeNull();
        return;
      }
      expect(model.applied).toHaveLength(1);
      if (rejected) {
        expect(model.workbench.current!.hasUnappliedChanges).toBe(true);
        expect(slot('canvas-relational-tree-join-type')).not.toBeNull();
        expect(container.querySelector('[role="alert"]')).not.toBeNull();
        return;
      }
      await reopenSavedModel(model, closeInspector, card);
    }
  );
});
