// @vitest-environment jsdom
import { act, createRef, useState } from 'react';
import {
  TransformSqlProjectionResponseSchema,
  type TransformSqlProjectionRequest,
} from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/dom';

import { applyCanvasInspectorNodeDraft } from './canvasInspectorAuthoringModel';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';
import { CanvasRelationalTreeWorkbench } from './CanvasRelationalTreeWorkbench';
import type { CanvasRelationalTreeWorkbenchHandle } from './CanvasRelationalTreeWorkbench';
import {
  container,
  COPY,
  root,
  setupWorkbenchTest,
} from './CanvasRelationalTreeWorkbench.test-support';
import {
  occurrenceGraph,
  occurrenceInput,
} from './relational-source-occurrence/occurrence.test.fixtures';
import { createSourceJoin } from './canvasSourceJoin';
import { JoinRel_JoinType } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';

const outputCard = '[data-slot="canvas-relational-tree-output-open"]';
const modelInspector = '[data-slot="canvas-model-output-inspector"]';
const outputAlias = '[data-slot="relation-output-field"] input:not([type="checkbox"])';

async function clickControl(scope: ParentNode, selector: string): Promise<void> {
  const control = scope.querySelector(selector);
  expect(control, selector).not.toBeNull();
  await act(async () => fireEvent.click(control!));
}

async function selectTab(inspector: Element, tab: string): Promise<void> {
  const trigger = inspector.querySelector(`[data-slot="canvas-operation-${tab}-tab"]`);
  expect(trigger).not.toBeNull();
  await act(async () => fireEvent.mouseDown(trigger!, { button: 0 }));
  expect(trigger!.getAttribute('aria-selected')).toBe('true');
}

async function editOutputAlias(inspector: Element, value: string): Promise<HTMLInputElement> {
  const input = inspector.querySelector<HTMLInputElement>(outputAlias);
  expect(input).not.toBeNull();
  await act(async () => fireEvent.input(input!, { target: { value } }));
  return input!;
}

describe('Model composition Workbench', () => {
  setupWorkbenchTest();

  it('traces an output to the correct occurrence and releases the highlight on tab change', async () => {
    const graph = occurrenceGraph();
    const draft = createSourceJoin({
      left: occurrenceInput,
      right: occurrenceInput,
      targetNodeId: graph.targetNode.id,
      leftFieldName: 'parent_id',
      rightFieldName: 'id',
      joinType: JoinRel_JoinType.INNER,
    });
    const node = applyDvtSubstraitSemanticDocument(
      graph.targetNode,
      encodeDvtSubstraitSemanticDocument(draft)
    );
    const onApplyNodeDraft = vi.fn(() => ({ outcome: 'no_changes' as const }));
    await act(async () =>
      root.render(
        <CanvasRelationalTreeWorkbench
          transformNode={node}
          nodes={[graph.source, node]}
          edges={graph.edges}
          copy={COPY}
          authoring={{ canEditNode: true, onApplyNodeDraft }}
        />
      )
    );
    await clickControl(container, outputCard);
    const inspector = container.querySelector(modelInspector)!;
    await selectTab(inspector, 'output');
    const field = inspector.querySelector<HTMLSelectElement>('[data-slot="model-lineage-field"]')!;
    expect(field).not.toBeNull();
    const marked = '[data-lineage-active="true"][data-operator="read"]';
    expect(container.querySelector(marked)).toBeNull();
    await act(async () => fireEvent.change(field, { target: { value: field.options[1]!.value } }));
    expect(container.querySelectorAll(marked)).toHaveLength(1);
    const first = container.querySelector<HTMLElement>(marked)!.dataset.relationId;
    await act(async () =>
      fireEvent.change(field, { target: { value: field.options[field.length - 1]!.value } })
    );
    const current = container.querySelector<HTMLElement>(marked)!.dataset.relationId;
    expect(current).not.toBe(first);
    await selectTab(inspector, 'properties');
    expect(container.querySelector(marked)).toBeNull();
    await selectTab(inspector, 'output');
    await clickControl(inspector, '[data-slot="model-lineage-follow"]');
    expect(
      container
        .querySelector('[aria-selected="true"][data-operator="read"]')
        ?.getAttribute('data-relation-id')
    ).toBe(current);
    expect(container.querySelector(marked)).toBeNull();
    expect(onApplyNodeDraft).not.toHaveBeenCalled();
  });

  it.each(['en', 'es'])(
    'keeps stale type codes out of the Model summary in %s without writes',
    async (locale) => {
      const graph = occurrenceGraph();
      const draft = createSourceJoin({
        left: occurrenceInput,
        right: occurrenceInput,
        targetNodeId: graph.targetNode.id,
        leftFieldName: 'parent_id',
        rightFieldName: 'id',
        joinType: JoinRel_JoinType.INNER,
      });
      draft.sidecar.relations.at(-1)!.displayName = 'left_join';
      const original = structuredClone(draft);
      const node = applyDvtSubstraitSemanticDocument(
        graph.targetNode,
        encodeDvtSubstraitSemanticDocument(draft)
      );
      const applied = vi.fn(() => ({ outcome: 'no_changes' as const }));
      await act(async () =>
        root.render(
          <CanvasRelationalTreeWorkbench
            transformNode={node}
            nodes={[graph.source, node]}
            edges={graph.edges}
            copy={{ ...COPY, ...resolveCanvasViewCopy(locale) }}
            authoring={{ canEditNode: true, onApplyNodeDraft: applied }}
          />
        )
      );
      await clickControl(container, outputCard);
      const step = container.querySelector(
        '[data-slot="canvas-model-composition-steps"] [data-step-operator="join"]'
      )!;
      expect(step.textContent).toContain('INNER JOIN');
      expect(step.textContent).not.toContain('left_join');
      expect(step.querySelectorAll('span.min-w-0 > span')).toHaveLength(1);
      expect(applied).not.toHaveBeenCalled();
      expect(draft).toEqual(original);
    }
  );

  it('opens a selected Source on Output with only its producer publication', async () => {
    const graph = occurrenceGraph();
    const onMapInput = vi.fn();
    const onRemoveInput = vi.fn();
    await act(async () =>
      root.render(
        <CanvasRelationalTreeWorkbench
          transformNode={graph.targetNode}
          nodes={graph.nodes}
          edges={graph.edges}
          copy={COPY}
          authoring={{
            canEditNode: true,
            onApplyNodeDraft: vi.fn(),
            onMapInput,
            onRemoveInput,
          }}
        />
      )
    );
    await clickControl(container, '[data-operator="read"]');
    const inspector = container.querySelector<HTMLElement>('[data-canvas-inspector="true"]')!;
    expect(
      inspector
        .querySelector('[data-slot="canvas-operation-output-tab"]')
        ?.getAttribute('data-state')
    ).toBe('active');
    expect(inspector.querySelector('[data-slot="source-occurrence-outputs"]')).not.toBeNull();
    expect(inspector.querySelectorAll('[data-slot="source-occurrence-remove-field"]')).toHaveLength(
      0
    );
    expect(inspector.querySelectorAll('[data-slot="source-occurrence-output-field"]')).toHaveLength(
      2
    );
    await clickControl(inspector, '[data-slot="canvas-relational-edit"]');
    expect(container.querySelectorAll('[data-slot="source-occurrence-remove-field"]')).toHaveLength(
      2
    );
    expect(onMapInput).not.toHaveBeenCalled();
    expect(onRemoveInput).not.toHaveBeenCalled();
    expect(inspector.querySelector('input[type="checkbox"]')).toBeNull();
  });

  it.each(['read', 'join'] as const)(
    'queries the selected %s relation only through its SQL action',
    async (operator) => {
      const graph = occurrenceGraph();
      const projectTransformSql = vi.fn(async (input: TransformSqlProjectionRequest) =>
        TransformSqlProjectionResponseSchema.parse({
          ...input,
          schemaVersion: 'canvas-transform-sql-projection.v1',
          draftRevision: 'saved',
          sql: 'select selected_relation',
          presentation: { status: 'unchanged', sql: 'select selected_relation', steps: [] },
          provenance: { sourceRefs: [occurrenceInput.source.sourceRef!] },
        })
      );
      await act(async () =>
        root.render(
          <CanvasRelationalTreeWorkbench
            transformNode={graph.targetNode}
            nodes={graph.nodes}
            edges={graph.edges}
            copy={COPY}
            codeProjection={{ canvasId: 'canvas-test', query: { projectTransformSql } }}
          />
        )
      );
      await clickControl(container, `[data-operator="${operator}"]`);
      const panel = container.querySelector('[data-canvas-inspector="true"]')!;
      expect(projectTransformSql).not.toHaveBeenCalled();
      await selectTab(panel, 'sql');
      expect(projectTransformSql).not.toHaveBeenCalled();
      await clickControl(panel, '[data-slot="canvas-model-sql-generate"]');
      expect(projectTransformSql).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          transformNodeId: graph.targetNode.id,
          relationId: expect.any(String),
          presentation: 'readable',
        })
      );
      expect(panel.querySelector('[data-slot="canvas-sql-presentation-result"]')).not.toBeNull();
    }
  );

  it('opens the Model output in the fixed inspector and commits a final-field alias', async () => {
    const graph = occurrenceGraph();
    const applied = vi.fn();
    function Host(): React.JSX.Element {
      const [node, setNode] = useState(graph.targetNode);
      return (
        <CanvasRelationalTreeWorkbench
          transformNode={node}
          nodes={[graph.source, node]}
          edges={graph.edges}
          copy={COPY}
          authoring={{
            canEditNode: true,
            onApplyNodeDraft: (_id, draft) => {
              applied(draft);
              setNode(applyCanvasInspectorNodeDraft(node, draft));
              return { outcome: 'no_changes' };
            },
          }}
        />
      );
    }

    await act(async () => root.render(<Host />));
    const output = container.querySelector<HTMLButtonElement>(outputCard);
    expect(output?.tagName).toBe('BUTTON');
    await clickControl(container, outputCard);

    const panel = container.querySelector(modelInspector)!;
    expect(panel).not.toBeNull();
    expect(
      panel
        .querySelector('[data-slot="canvas-operation-output-tab"]')
        ?.getAttribute('aria-selected')
    ).toBe('true');
    expect(container.querySelectorAll('[data-canvas-inspector="true"]')).toHaveLength(1);
    const dock = panel.closest('[data-slot="canvas-model-inspector-dock"]');
    expect(dock?.closest('[data-slot="canvas-relational-tree-inspection"]')).toBeTruthy();
    expect(dock?.querySelector('[data-slot="canvas-model-inputs"]')).toBeTruthy();
    expect(
      container.querySelector('[data-slot="canvas-contextual-workbench-drag-handle"]')
    ).toBeNull();
    expect(
      panel.querySelectorAll('[data-slot="canvas-model-composition-steps"] [data-kind="input"]')
    ).toHaveLength(2);
    expect(
      panel.querySelectorAll('[data-slot="canvas-model-composition-steps"] [data-kind="operation"]')
    ).toHaveLength(1);

    await selectTab(panel, 'properties');
    await clickControl(container, outputCard);
    expect(
      panel
        .querySelector('[data-slot="canvas-operation-output-tab"]')
        ?.getAttribute('aria-selected')
    ).toBe('true');

    await clickControl(panel, '[data-slot="canvas-relational-edit"]');
    const alias = await editOutputAlias(panel, 'order_key');
    await act(async () => fireEvent.focusOut(alias));

    const draft = applied.mock.calls.at(-1)?.[0] as CanvasInspectorNodeDraft;
    expect(draft.dvt?.kind).toBe('transform');
    expect(draft.dvt).toMatchObject({
      mode: 'substrait',
      sidecar: {
        fields: expect.arrayContaining([expect.objectContaining({ displayName: 'order_key' })]),
      },
    });

    await clickControl(panel, '[data-slot="canvas-relational-collapse"]');
    expect(container.querySelector(modelInspector)).toBeNull();
    await clickControl(container, outputCard);
    const reopened = container.querySelector(modelInspector)!;
    expect(reopened).not.toBeNull();
    expect(
      reopened.querySelector('[data-slot="canvas-relational-edit"]')?.getAttribute('aria-pressed')
    ).toBe('false');
    expect(reopened.querySelector('[data-slot="canvas-operation-sql-tab"]')).toHaveProperty(
      'disabled',
      false
    );
    expect(reopened.querySelector('[data-slot="relation-output-field"] input')).toBeNull();
    expect(applied).toHaveBeenCalledOnce();
  });

  it('keeps exactly one fixed inspector when an operation is selected', async () => {
    const graph = occurrenceGraph();
    const applied = vi.fn(() => ({ outcome: 'no_changes' as const }));
    await act(async () =>
      root.render(
        <CanvasRelationalTreeWorkbench
          transformNode={graph.targetNode}
          nodes={graph.nodes}
          edges={graph.edges}
          copy={COPY}
          authoring={{ canEditNode: true, onApplyNodeDraft: applied }}
        />
      )
    );
    await clickControl(container, outputCard);
    await clickControl(container, '[data-operator="join"]');
    expect(container.querySelector(modelInspector)).toBeNull();
    expect(container.querySelectorAll('[data-canvas-inspector="true"]')).toHaveLength(1);
    expect(applied).not.toHaveBeenCalled();
  });

  it('includes a pending output alias in the navigation transaction', async () => {
    const graph = occurrenceGraph();
    const applied = vi.fn(() => ({ outcome: 'no_changes' as const }));
    const projectTransformSql = vi
      .fn()
      .mockRejectedValue(new Error('Unexpected SQL query while editing'));
    const handle = createRef<CanvasRelationalTreeWorkbenchHandle>();
    await act(async () =>
      root.render(
        <CanvasRelationalTreeWorkbench
          ref={handle}
          codeProjection={{ canvasId: 'canvas-test', query: { projectTransformSql } }}
          transformNode={graph.targetNode}
          nodes={graph.nodes}
          edges={graph.edges}
          copy={COPY}
          authoring={{ canEditNode: true, onApplyNodeDraft: applied }}
        />
      )
    );
    await clickControl(container, outputCard);
    const panel = container.querySelector(modelInspector)!;
    await selectTab(panel, 'sql');
    expect(projectTransformSql).not.toHaveBeenCalled();
    await clickControl(panel, '[data-slot="canvas-relational-edit"]');
    expect(
      panel.querySelector('[data-slot="canvas-operation-sql-tab"]')!.getAttribute('aria-selected')
    ).toBe('true');
    expect(container.querySelector('[data-slot="canvas-operation-sql-editing"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="canvas-model-sql-generate"]')).toBeNull();
    await selectTab(panel, 'output');
    await editOutputAlias(panel, 'pending_alias');

    expect(applied).not.toHaveBeenCalled();
    expect(handle.current?.hasUnappliedChanges).toBe(true);
    expect(handle.current?.canApply).toBe(false);
    expect(projectTransformSql).not.toHaveBeenCalled();
    await selectTab(panel, 'sql');
    expect(panel.querySelector('[data-slot="canvas-operation-sql-editing"]')).not.toBeNull();
    await selectTab(panel, 'properties');
    await clickControl(container, outputCard);
    expect(panel.querySelector<HTMLInputElement>(outputAlias)!.value).toBe('pending_alias');
    expect(
      panel
        .querySelector('[data-slot="canvas-operation-output-tab"]')!
        .getAttribute('aria-selected')
    ).toBe('true');
    expect(container.querySelector('[data-slot="canvas-model-sql-output"]')).toBeNull();
    expect(projectTransformSql).not.toHaveBeenCalled();
    expect(applied).not.toHaveBeenCalled();
    expect(handle.current?.hasUnappliedChanges).toBe(true);

    await act(async () => handle.current!.cancel());

    expect(container.querySelector(modelInspector)).toBeNull();
    expect(handle.current!.hasUnappliedChanges).toBe(false);
    expect(applied).not.toHaveBeenCalled();
  });
});
