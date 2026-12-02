// @vitest-environment jsdom
import React, { act } from 'react';
import { describe, expect, it, type Mock, vi } from 'vitest';

import { CanvasRelationalTreeWorkbench } from './CanvasRelationalTreeWorkbench';
import {
  connectWorkbenchOutput,
  disconnectWorkbenchOutput,
  dropWorkbenchSource,
  removeWorkbenchConnection,
  stageWorkbenchOperation,
} from './CanvasRelationalTreeWorkbench.gestures.test-support';
import {
  container,
  COPY,
  root,
  setupWorkbenchTest,
} from './CanvasRelationalTreeWorkbench.test-support';
import { occurrenceGraph } from './relational-source-occurrence/occurrence.test.fixtures';
import { pendingSourceOutputPorts } from './CanvasRelationalTreeWorkbench.operation-drag.test-support';
import * as sourceOutput from './canvasSourceOutputDefaults';

const outputInspector = '[data-slot="canvas-model-output-inspector"]';
const outputCard = '[data-slot="canvas-relational-tree-output-open"]';
const operationEditor = '[data-slot="canvas-relational-tree-inline-editor"]:not([hidden])';
const stagedCard = '[data-pending-operation="true"] [data-slot="canvas-relational-tree-node"]';
const pendingSource = '[data-pending="true"][data-operator="read"]';

describe('Model Output in an active relational draft', () => {
  setupWorkbenchTest();

  it('waits for terminal fields before saving a configured Output', async () => {
    const { apply, sourceId } = await renderDraftWorkbench();
    await disconnectWorkbenchOutput(container);
    await dropWorkbenchSource(sourceId);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const initialize = sourceOutput.initializeCanvasSourceOutputs;
    const delayed = vi
      .spyOn(sourceOutput, 'initializeCanvasSourceOutputs')
      .mockImplementation(async (args) => {
        await gate;
        return initialize(args);
      });
    try {
      await connectWorkbenchOutput(container, pendingSourceOutputPorts()[0]);
      const button = container.querySelector<HTMLButtonElement>(
        '[data-slot="canvas-relational-tree-apply"]'
      )!;
      expect(delayed).toHaveBeenCalled();
      expect(button.disabled).toBe(true);
      await act(async () => button.click());
      expect(apply).not.toHaveBeenCalled();
      await act(async () => release());
      expect(button.disabled).toBe(false);
      await act(async () => button.click());
      expect(apply).toHaveBeenCalledExactlyOnceWith(
        expect.any(String),
        expect.objectContaining({ dvt: expect.objectContaining({ mode: 'substrait' }) }),
        undefined
      );
    } finally {
      release();
      delayed.mockRestore();
    }
  });

  it('shows saved SQL in a clean edit session and gates SQL after changing the output', async () => {
    const { apply, projectTransformSql } = await renderDraftWorkbench();
    expect(container.querySelector('[data-slot="canvas-relational-tree-draft"]')).not.toBeNull();
    const originalEditor = container.querySelector(operationEditor);
    expect(originalEditor).not.toBeNull();

    await clickWorkbenchElement(outputCard);
    const inspector = container.querySelector(outputInspector)!;
    expect(inspector.querySelector('[data-slot="canvas-operation-properties-tab"]')).not.toBeNull();
    expect(
      inspector
        .querySelector('[data-slot="canvas-operation-output-tab"]')
        ?.getAttribute('aria-selected')
    ).toBe('true');
    expect(
      inspector.querySelectorAll('[data-slot="relation-output-field"]').length
    ).toBeGreaterThan(0);
    expect(container.querySelector(operationEditor)).toBe(originalEditor);
    await act(async () => {
      inspector
        .querySelector('[data-slot="canvas-operation-sql-tab"]')!
        .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    });
    expect(
      container.querySelector<HTMLButtonElement>('[data-slot="canvas-relational-tree-apply"]')
        ?.disabled
    ).toBe(true);
    expect(inspector.querySelector('[data-slot="canvas-model-sql-generate"]')).not.toBeNull();
    await clickWorkbenchElement(`${outputInspector} [data-slot="canvas-relational-collapse"]`);
    expect(container.querySelector(outputInspector)).toBeNull();
    expect(container.querySelector(operationEditor)).toBe(originalEditor);

    await removeWorkbenchConnection(
      container.querySelector('[data-slot="canvas-relational-output-edge-action"]')!
    );
    expect(container.querySelector(outputInspector)).toBeNull();
    await clickWorkbenchElement(outputCard);
    const unavailable = container.querySelector(`${outputInspector} [data-value="output"]`);
    expect(unavailable?.textContent).toContain(COPY.relationalTreeUnavailableMessage);
    expect(unavailable?.querySelector('[data-slot="relation-output-field"]')).toBeNull();
    await act(async () => {
      container
        .querySelector(`${outputInspector} [data-slot="canvas-operation-sql-tab"]`)!
        .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    });
    expect(container.querySelector(outputInspector)?.textContent).toContain(
      'Apply the model changes before generating SQL.'
    );
    expect(container.querySelector('[data-slot="canvas-model-sql-generate"]')).toBeNull();
    expect(projectTransformSql).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it('returns to operation and Source inspectors on explicit selection or creation', async () => {
    const { sourceId, apply, projectTransformSql } = await renderDraftWorkbench();
    await clickWorkbenchElement(outputCard);
    await stageWorkbenchOperation('projection');
    expect(container.querySelector(outputInspector)).toBeNull();
    expect(
      container.querySelector('[data-slot="canvas-staged-operation-inspector"]')
    ).not.toBeNull();

    await clickWorkbenchElement(outputCard);
    await clickWorkbenchElement(stagedCard);
    expect(container.querySelector(outputInspector)).toBeNull();

    await clickWorkbenchElement(outputCard);
    await dropWorkbenchSource(sourceId);
    expect(container.querySelector(outputInspector)).toBeNull();
    expect(container.querySelector(pendingSource)).not.toBeNull();

    await clickWorkbenchElement(outputCard);
    await clickWorkbenchElement(pendingSource);
    expect(container.querySelector(outputInspector)).toBeNull();
    expect(apply).not.toHaveBeenCalled();
    expect(projectTransformSql).not.toHaveBeenCalled();
  });
});

async function renderDraftWorkbench(): Promise<{
  sourceId: string;
  apply: Mock<() => { outcome: 'no_changes' }>;
  projectTransformSql: Mock;
}> {
  const graph = occurrenceGraph();
  const apply = vi.fn(() => ({ outcome: 'no_changes' as const }));
  const projectTransformSql = vi.fn();
  await act(async () =>
    root.render(
      <CanvasRelationalTreeWorkbench
        transformNode={graph.targetNode}
        nodes={graph.nodes}
        edges={graph.edges}
        copy={COPY}
        authoring={{ canEditNode: true, onApplyNodeDraft: apply }}
        codeProjection={{ canvasId: 'canvas-test', query: { projectTransformSql } }}
      />
    )
  );
  await clickWorkbenchElement('[data-slot="canvas-relational-tree-node"][data-operator="join"]');
  await clickWorkbenchElement('[data-slot="canvas-relational-edit"]');
  return { sourceId: graph.source.id, apply, projectTransformSql };
}

async function clickWorkbenchElement(selector: string): Promise<void> {
  await act(async () => container.querySelector<HTMLElement>(selector)!.click());
}
