// @vitest-environment jsdom
/** Catalogue drops edit the open Model transaction; they never navigate or write before Apply. */
import React, { act } from 'react';
import {
  WorkspaceDbtModelReferenceSchema,
  allocateDvtRelationId,
  allocateDvtFieldId,
} from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';
import { CanvasRelationalTreeWorkbench } from './CanvasRelationalTreeWorkbench';
import {
  COPY,
  container,
  root,
  setupWorkbenchTest,
} from './CanvasRelationalTreeWorkbench.test-support';
import { createModelOutputDependencyFixture } from './canvasModelOutputDependency.test-support';
import { CANVAS_MODEL_COMPOSITION_DRAG_MIME_TYPE } from './canvasNodeDropPayload';
import { CanvasModelBrowser, type CanvasModelBrowserPresentation } from './CanvasModelBrowser';
import { useCanvasRelationalTreeWorkbenchModel } from './useCanvasRelationalTreeWorkbenchModel';
import { dbtModelProjection, observedModelReceipt } from './canvasDbtModelReference.test-fixtures';
import { DbtProjectGraphProjectionSchema } from '@dvt/contracts';
import { canvasDbtModelDefinitionId } from './canvasDbtModelReference';
import type { CanvasRelationalTreeAuthoringContract } from './canvasRelationalTreeWorkbench.types';
import { initialCanvasExplorerConnections } from './explorer/useCanvasExplorerCatalogPresentation';

const workspaceScope = 'project/native';
const modelBrowser: CanvasModelBrowserPresentation = {
  scopeKey: workspaceScope,
  mode: 'semantic',
  onSelect: () => false,
  cataloguePresentation: {
    query: '',
    open: true,
    sourcesOpen: true,
    sourceQuery: '',
    onSourceQuery: () => {},
    expandedIds: new Set(),
    connections: { value: initialCanvasExplorerConnections, update: () => {} },
    onQuery: () => {},
    onOpenChange: () => {},
    onSourcesOpenChange: () => {},
    onToggleDetails: () => {},
  },
};

async function renderDropTarget(
  props: React.ComponentProps<typeof CanvasRelationalTreeWorkbench>,
  browser = modelBrowser
): Promise<void> {
  await act(async () => {
    root.render(
      <CanvasModelBrowser.Provider value={browser}>
        <CanvasRelationalTreeWorkbench {...props} />
      </CanvasModelBrowser.Provider>
    );
  });
}

async function dropModel(id: string, scopeKey = workspaceScope): Promise<void> {
  const event = new MouseEvent('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', {
    value: {
      types: [CANVAS_MODEL_COMPOSITION_DRAG_MIME_TYPE],
      getData: (type: string) =>
        type === CANVAS_MODEL_COMPOSITION_DRAG_MIME_TYPE ? JSON.stringify({ id, scopeKey }) : '',
    },
  });
  await act(async () => {
    container.querySelector('[data-slot="canvas-relational-tree-surface"]')!.dispatchEvent(event);
  });
}

describe('working Models inside the open Model', () => {
  setupWorkbenchTest();
  it('keeps file-only discovery private through Cancel and refreshes once for Apply', async () => {
    const graph = await createModelOutputDependencyFixture();
    const projection = DbtProjectGraphProjectionSchema.parse({
      ...dbtModelProjection,
      executionTarget: {
        ...dbtModelProjection.executionTarget,
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          provider: 'postgres',
          connectionId: 'warehouse-main',
        },
      },
    });
    const refresh = vi.fn(async () => projection);
    const apply = vi.fn<CanvasRelationalTreeAuthoringContract['onApplyNodeDraft']>(() => ({
      outcome: 'no_changes',
    }));
    const context: CanvasModelBrowserPresentation = {
      ...modelBrowser,
      fileModels: {
        projection,
        refresh,
        observeOutput: async (reference) => observedModelReceipt(reference),
      },
    };
    const id = canvasDbtModelDefinitionId(
      projection.authorityBinding.canvasId,
      'model.demo.clientes'
    );
    await renderDropTarget(
      {
        transformNode: graph.producer,
        nodes: graph.nodes,
        edges: graph.edges,
        copy: COPY,
        authoring: { canEditNode: true, onApplyNodeDraft: apply },
      },
      context
    );
    await dropModel(id, context.scopeKey!);
    expect(container.querySelectorAll('[data-pending="true"]')).toHaveLength(1);
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[data-slot="canvas-relational-tree-cancel"]')!
        .click()
    );
    expect(refresh).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    await dropModel(id, context.scopeKey!);
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[data-slot="canvas-relational-tree-apply"]')!
        .click()
    );
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledTimes(1);
    const staged = apply.mock.calls[0]?.[2]?.modelCopies?.[0]?.copy;
    expect(staged).toMatchObject({ discovery: { definition: { id } }, node: { definitionId: id } });
    expect(graph.nodes.some((node) => node.id === id)).toBe(false);
  });
  it('uses the registered dbt publication as a private linked Input and Cancel discards it', async () => {
    const graph = await createModelOutputDependencyFixture();
    const definition = {
      ...graph.producer,
      id: 'registered-clientes',
      name: 'clientes',
      path: 'models/clientes.sql',
      metadata: {
        dbtModelReference: WorkspaceDbtModelReferenceSchema.parse({
          schemaVersion: 'workspace-dbt-model-reference.v1',
          canvasId: 'file-owner',
          uniqueId: 'model.demo.clientes',
          connectionRef: {
            schemaVersion: 'connection-ref.v1',
            provider: 'postgres',
            connectionId: 'warehouse-main',
          },
          relationId: allocateDvtRelationId(),
          fields: [
            { fieldId: allocateDvtFieldId(), name: 'client_id', dataType: 'text', nullable: true },
          ],
        }),
      },
    };
    const apply = vi.fn();
    await renderDropTarget(
      {
        transformNode: graph.producer,
        nodes: [...graph.nodes, definition],
        edges: graph.edges,
        copy: COPY,
        authoring: { canEditNode: true, onApplyNodeDraft: apply },
      },
      {
        ...modelBrowser,
        fileModels: {
          projection: undefined,
          refresh: async () => undefined,
          observeOutput: async (reference) => observedModelReceipt(reference),
        },
      }
    );
    await dropModel(definition.id);
    expect(container.querySelectorAll('[data-pending="true"]')).toHaveLength(1);
    expect(container.querySelector('[data-pending="true"]')?.textContent).toContain('clientes');
    expect(apply).not.toHaveBeenCalled();
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[data-slot="canvas-relational-tree-cancel"]')!
        .click()
    );
    expect(container.querySelectorAll('[data-pending="true"]')).toHaveLength(0);
    expect(apply).not.toHaveBeenCalled();
    expect(definition.metadata.dbtModelReference.uniqueId).toBe('model.demo.clientes');
    expect('transformAuthoring' in definition.metadata).toBe(false);
  });

  it('reuses an incoming physical Source occurrence and refreshes admission for a new receiver', async () => {
    const graph = await createModelOutputDependencyFixture();
    const apply = vi.fn();
    let model: ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
    function Host({ target }: { target: typeof graph.consumer }): null {
      model = useCanvasRelationalTreeWorkbenchModel({
        transformNode: target,
        nodes: graph.nodes,
        edges: graph.edges,
        copy: COPY,
        authoring: { canEditNode: true, onApplyNodeDraft: apply },
      });
      return null;
    }
    await act(async () => root.render(<Host target={graph.consumer} />));
    expect(model!.modelComposition.nodeIds.has(graph.right.id)).toBe(true);
    await act(async () => {
      expect(model!.modelComposition.copy(graph.right.id)).toBe(true);
    });
    expect(model!.session.active).toBe(true);
    expect(model!.session.occurrences.pending).toHaveLength(1);
    await act(async () => root.render(<Host target={graph.producer} />));
    expect(model!.modelComposition.nodeIds.has(graph.right.id)).toBe(true);
    expect(apply).not.toHaveBeenCalled();
  });

  it('does not publish private copies through the separate output-order command', async () => {
    const graph = await createModelOutputDependencyFixture();
    const apply = vi.fn(() => ({ outcome: 'rejected', reason: 'invalid_draft' }) as const);
    let model: ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
    function Host(): React.JSX.Element | null {
      model = useCanvasRelationalTreeWorkbenchModel({
        transformNode: graph.consumer,
        nodes: graph.nodes,
        edges: graph.edges,
        copy: COPY,
        authoring: { canEditNode: true, onApplyNodeDraft: apply },
      });
      return null;
    }
    await act(async () => {
      root.render(<Host />);
    });
    await act(async () => {
      expect(model!.modelComposition.copy(graph.producer.id)).toBe(true);
    });
    await act(async () => {
      expect(model!.session.applyOutputOrder(graph.consumerDocument)).toBe(false);
    });
    expect(model!.session.occurrences.pending).toHaveLength(1);
    expect(apply).not.toHaveBeenCalled();
  });

  it('stages independent copies in the same receiver and Cancel discards them without writes', async () => {
    const graph = await createModelOutputDependencyFixture();
    const original = structuredClone(graph.producer);
    const apply = vi.fn();
    await renderDropTarget({
      transformNode: graph.consumer,
      nodes: graph.nodes,
      edges: graph.edges,
      copy: COPY,
      authoring: { canEditNode: true, onApplyNodeDraft: apply },
    });
    await dropModel(graph.producer.id);
    await dropModel(graph.producer.id);
    const cards = [...container.querySelectorAll('[data-pending="true"]')];
    expect(cards).toHaveLength(2);
    expect(new Set(cards.map((card) => card.getAttribute('data-relation-id'))).size).toBe(2);
    expect(
      container.querySelector('[data-slot="canvas-relational-tree-workbench"]')
    ).not.toBeNull();
    expect(apply).not.toHaveBeenCalled();
    expect(graph.producer).toEqual(original);
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-slot="canvas-relational-tree-cancel"]')!
        .click();
    });
    expect(container.querySelectorAll('[data-pending="true"]')).toHaveLength(0);
    expect(apply).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'does not mutate on denied permission or a foreign Canvas scope (%s)',
    async (editable) => {
      const graph = await createModelOutputDependencyFixture();
      const apply = vi.fn();
      await renderDropTarget({
        transformNode: graph.consumer,
        nodes: graph.nodes,
        edges: graph.edges,
        copy: COPY,
        authoring: { canEditNode: editable, onApplyNodeDraft: apply },
      });
      await dropModel(graph.producer.id, editable ? 'another-canvas' : workspaceScope);
      expect(container.querySelectorAll('[data-pending="true"]')).toHaveLength(0);
      expect(apply).not.toHaveBeenCalled();
    }
  );

  it('invalidates private copies when the workspace changes even when Model identities are reused', async () => {
    const graph = await createModelOutputDependencyFixture();
    const apply = vi.fn();
    const context: CanvasModelBrowserPresentation = {
      ...modelBrowser,
      scopeKey: 'tenant-A/project-A/main',
    };
    const render = (scopeKey: string): React.ReactElement => (
      <CanvasModelBrowser.Provider value={{ ...context, scopeKey }}>
        <CanvasRelationalTreeWorkbench
          transformNode={graph.consumer}
          nodes={graph.nodes}
          edges={graph.edges}
          copy={COPY}
          authoring={{ canEditNode: true, onApplyNodeDraft: apply }}
        />
      </CanvasModelBrowser.Provider>
    );
    await act(async () => {
      root.render(render(context.scopeKey!));
    });
    await dropModel(graph.producer.id, context.scopeKey!);
    expect(container.querySelectorAll('[data-pending="true"]')).toHaveLength(1);
    await act(async () => {
      root.render(render('tenant-B/project-B/main'));
    });
    expect(container.querySelectorAll('[data-pending="true"]')).toHaveLength(0);
    await dropModel(graph.producer.id, context.scopeKey!);
    expect(container.querySelectorAll('[data-pending="true"]')).toHaveLength(0);
    expect(apply).not.toHaveBeenCalled();
  });
});
