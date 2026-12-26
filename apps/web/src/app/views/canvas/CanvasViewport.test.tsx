// @vitest-environment jsdom

import { act } from 'react';
import { fireEvent, screen } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@xyflow/react', () => import('./canvasViewportXyflowTestAdapter'));
vi.mock(
  '../../plugins/nodeTypeRegistry',
  () => import('./canvasViewportNodeTypeRegistryTestAdapter')
);

import { useCanvasInteractionStore } from '../../stores/canvasInteractionStore';
import { buildTestNodeKind } from './canvasKindRegistration.testSupport';
import type { CanvasProjectElementsInput } from './explorer/CanvasExplorer.types';
import { deriveCanvasPaletteTokens, normalizeCanvasPaletteId } from './canvasPalette';
import { canvasViewCopy, resolveCanvasViewCopy } from './canvasCopyCatalog';
import { buildCanvasReactFlowAriaLabelConfig } from './CanvasGraphSurface';
import {
  buildCanvasViewportProps,
  createCanvasViewportHarness,
  getCanvasViewportRegistryMock,
  getCanvasViewportXyflowState,
  type CanvasViewportProps,
} from './CanvasViewport.testHarness';

const mockResolveNodeKindRegistration = getCanvasViewportRegistryMock();
const xyflowState = getCanvasViewportXyflowState();

type ReactFlowNodeDragCallback = (
  event: unknown,
  node: CanvasViewportProps['nodesWithImpact'][number],
  nodes: CanvasViewportProps['nodesWithImpact']
) => void;

describe('CanvasViewport', () => {
  let container: HTMLDivElement;
  let renderViewport: (props?: Partial<CanvasViewportProps>) => Promise<CanvasViewportProps>;
  let unmountViewport: () => void;
  let placed: (id: string) => void;

  beforeEach(() => {
    const harness = createCanvasViewportHarness();
    container = harness.container;
    renderViewport = harness.render;
    unmountViewport = harness.unmount;
    placed = harness.placed;
  });

  afterEach(() => {
    unmountViewport();
    vi.useRealTimers();
  });

  it('rejects a protected keyboard deletion before the incident edges are removed', async () => {
    const source = { id: 'a', data: {}, position: { x: 0, y: 0 } };
    const consumer = { ...source, id: 'b' };
    const edge = { id: 'input', source: 'a', target: 'b' };
    await renderViewport({
      nodesWithImpact: [source, consumer],
      edges: [edge],
      publicationRequirements: [{ publicationId: 'b', requires: ['a'] }],
    });
    const beforeDelete = xyflowState.lastReactFlowProps?.onBeforeDelete as (selection: {
      nodes: (typeof source)[];
      edges: (typeof edge)[];
    }) => Promise<boolean>;
    await expect(beforeDelete({ nodes: [source], edges: [edge] })).resolves.toBe(false);
    await expect(beforeDelete({ nodes: [source, consumer], edges: [edge] })).resolves.toBe(true);
    await expect(beforeDelete({ nodes: [], edges: [edge] })).resolves.toBe(true);
  });

  it('opens Add at the background pointer without inspecting, zooming or creating before selection', async () => {
    const registration = {
      ...buildTestNodeKind('dvt:transform', 'Model'),
      role: 'transform' as const,
    };
    const props = await renderViewport({ authoringNodeKinds: [registration] });
    const surface = container.querySelector<HTMLElement>(
      '[data-slot="canvas-viewport-context-surface"]'
    )!;
    await act(async () => fireEvent.click(surface));
    expect(
      document.querySelector('[data-slot="canvas-context-menu-add-catalog-layout"]')
    ).toBeNull();
    await act(async () =>
      fireEvent.doubleClick(surface, { clientX: 180, clientY: 240, detail: 2 })
    );
    expect(
      document.querySelector('[data-slot="canvas-context-menu-add-catalog-layout"]')
    ).not.toBeNull();
    expect(props.onCreateAuthoringNode).not.toHaveBeenCalled();
    expect(props.onInspectNode).not.toHaveBeenCalled();
    expect(xyflowState.lastReactFlowProps?.zoomOnDoubleClick).toBe(false);
    await act(async () =>
      fireEvent.click(document.querySelector('[data-registration-kind="dvt:transform"]')!)
    );
    expect(props.onCreateAuthoringNode).toHaveBeenCalledExactlyOnceWith(registration, {
      x: 280,
      y: 200,
    });
  });

  it.each(['node', 'edge', 'control', 'nested'])(
    'does not open the background catalog from a %s gesture',
    async (kind) => {
      await renderViewport({ authoringNodeKinds: [buildTestNodeKind('dvt:transform', 'Model')] });
      const surface = container.querySelector<HTMLElement>(
        '[data-slot="canvas-viewport-context-surface"]'
      )!;
      const child = document.createElement(kind === 'control' ? 'button' : 'div');
      if (kind === 'node') child.className = 'react-flow__node';
      if (kind === 'edge') child.className = 'react-flow__edge';
      if (kind === 'nested') child.setAttribute('data-canvas-viewport', '');
      surface.append(child);
      await act(async () => fireEvent.doubleClick(child, { detail: 2 }));
      expect(
        document.querySelector('[data-slot="canvas-context-menu-add-catalog-layout"]')
      ).toBeNull();
    }
  );
  it('keeps a read-only background side-effect free', async () => {
    const props = await renderViewport({ canEditEdges: false });
    const surface = container.querySelector<HTMLElement>(
      '[data-slot="canvas-viewport-context-surface"]'
    )!;
    await act(async () => fireEvent.doubleClick(surface, { detail: 2 }));
    expect(
      document.querySelector('[data-slot="canvas-context-menu-add-catalog-layout"]')
    ).toBeNull();
    expect(props.onCreateAuthoringNode).not.toHaveBeenCalled();
    expect(props.onInspectNode).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    'delegates model addition at the Canvas center only when writable=%s',
    async (writable) => {
      const registration = {
        ...buildTestNodeKind('dvt:transform', 'Model'),
        role: 'transform' as const,
        allowsIncoming: true,
      };
      const props = await renderViewport({
        canEditEdges: writable,
        authoringNodeKinds: [registration],
      });
      const viewport = container.querySelector<HTMLElement>('[data-testid="canvas-viewport"]')!;
      vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 800, 600));
      xyflowState.fitView.mockClear();
      const trigger = screen.getByRole<HTMLButtonElement>('button', { name: 'New' });
      await act(async () => fireEvent.click(trigger));
      expect(props.onCreateAuthoringNode).not.toHaveBeenCalled();
      expect(trigger.textContent).toBe('');
      const model = screen.getByRole<HTMLButtonElement>('button', { name: 'Model' });
      expect(model.disabled).toBe(!writable);
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'SQL' }).disabled).toBe(false);
      await act(async () => fireEvent.click(model));
      const item = document.querySelector<HTMLButtonElement>(
        '[data-registration-kind="dvt:transform"]'
      );
      if (writable) {
        expect(item).not.toBeNull();
        expect(document.querySelector('[data-registration-kind="dvt:source"]')).toBeNull();
        await act(async () => fireEvent.click(item!));
        expect(props.onCreateAuthoringNode).toHaveBeenCalledExactlyOnceWith(registration, {
          x: 600,
          y: 310,
        });
      } else {
        expect(item).toBeNull();
        expect(props.onCreateAuthoringNode).not.toHaveBeenCalled();
      }
      expect(xyflowState.fitView).not.toHaveBeenCalled();
    }
  );

  it('keeps source import in the Canvas context rather than offering it as a new document', async () => {
    const onOpenSourceImport = vi.fn();
    await renderViewport({ canOpenSourceImport: true, onOpenSourceImport });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'New' })));
    expect(screen.getByRole('button', { name: 'SQL' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Import source' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Other components' })).toBeNull();
    expect(onOpenSourceImport).not.toHaveBeenCalled();
  });

  it('keeps reference placement independent of edge authoring', async () => {
    await renderViewport({
      canEditEdges: false,
      referencePlacementScope: 'scope',
      sourceCatalogue: [
        {
          id: 'source',
          name: 'Orders',
          pluginId: 'dvt',
          kind: 'dvt:source',
          role: 'input',
          status: 'idle',
          tags: [],
          metadata: { authority: 'dbt-project-files', resourceType: 'source' },
        },
        {
          id: 'model',
          name: 'Revenue',
          pluginId: 'dvt',
          kind: 'dvt:transform',
          role: 'transform',
          status: 'idle',
          tags: [],
          metadata: { authority: 'dbt-project-files', resourceType: 'model' },
        },
      ],
    });
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Orders' }).draggable).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Revenue' }).draggable).toBe(true);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'New' })));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Flow' }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Model' }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'SQL' }).disabled).toBe(false);
  });

  it('qualifies only actual file definitions with the explicit catalogue Canvas owner', async () => {
    // Scoped file identity cannot be reconstructed from an id prefix or the Canvas layout key.
    const renderElements = vi.fn((_input: CanvasProjectElementsInput) => null);
    const onInspectNode = vi.fn();
    await renderViewport({
      onInspectNode,
      sourceCatalogueCanvasId: 'file-canvas',
      sourceCatalogue: [
        {
          id: 'model.demo.orders',
          name: 'Orders',
          pluginId: 'dvt',
          kind: 'dvt:transform',
          role: 'transform',
          status: 'idle',
          tags: [],
          metadata: {
            authority: 'dbt-project-files',
            resourceType: 'model',
            dbtUniqueId: 'model.demo.orders',
          },
        },
        {
          id: 'native-model',
          name: 'Orders',
          pluginId: 'dvt',
          kind: 'dvt:transform',
          role: 'transform',
          status: 'idle',
          tags: [],
          metadata: { dbtUniqueId: 'model.demo.orders' },
        },
      ],
      projectFiles: { onActivate: async () => true, onCanvas: () => undefined, renderElements },
    });
    const items = renderElements.mock.lastCall?.[0].items;
    expect(items?.map((item) => item.definitionIdentity)).toEqual([
      { canvasId: 'file-canvas', uniqueId: 'model.demo.orders' },
      undefined,
    ]);
    expect(onInspectNode).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    'inspects catalogue definitions without placement or camera movement (writable=%s)',
    async (writable) => {
      const onInspectNode = vi.fn();
      const props = await renderViewport({
        canEditEdges: writable,
        onInspectNode,
        sourceCatalogue: [
          {
            id: 'orders',
            name: 'Orders',
            pluginId: 'dvt',
            kind: 'dvt:source',
            role: 'input',
            status: 'idle',
            tags: [],
          },
        ],
      });
      const viewport = container.querySelector<HTMLElement>('[data-testid="canvas-viewport"]')!;
      vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 800, 600));
      xyflowState.fitView.mockClear();
      xyflowState.setViewport.mockClear();
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Orders' })));
      expect(onInspectNode).toHaveBeenCalledExactlyOnceWith({
        kind: 'canonical-node',
        nodeId: 'orders',
      });
      expect(props.onDrop).not.toHaveBeenCalled();
      expect(props.onCreateAuthoringNode).not.toHaveBeenCalled();
      expect(props.onNodesChange).not.toHaveBeenCalled();
      expect(xyflowState.fitView).not.toHaveBeenCalled();
      expect(xyflowState.setViewport).not.toHaveBeenCalled();
    }
  );

  it('focuses impact on the original source when a model input is expanded', async () => {
    const onImpactFocusNodeChange = vi.fn();
    await renderViewport({ onImpactFocusNodeChange });
    const card = document.createElement('div');
    card.className = 'react-flow__node';
    card.dataset.id = 'model';
    const input = document.createElement('li');
    input.dataset.inputId = 'model/lines';
    input.dataset.sourceId = 'lines';
    const toggle = document.createElement('button');
    input.append(toggle);
    card.append(input);
    container.querySelector('[data-slot=canvas-viewport-context-surface]')!.append(card);
    await act(async () => {
      toggle.focus();
    });
    expect(onImpactFocusNodeChange).toHaveBeenLastCalledWith('lines');
  });

  it('shows Flow and a labelled compact toggle before any output is available', async () => {
    await renderViewport({
      sourceCatalogueCanvasId: 'control',
      nodesWithImpact: [
        {
          id: 'source',
          position: { x: 0, y: 0 },
          data: { name: 'Orders', flowConsumers: new Set(['model']) },
        },
        { id: 'model', position: { x: 500, y: 0 }, data: { name: 'Sales' } },
      ],
      edges: [{ id: 'dependency', source: 'source', target: 'model' }],
      viewport: { x: 12, y: 10, zoom: 1 },
    });
    expect(screen.getByText('Flow')).toBeTruthy();
    const toggle = screen.getByRole('button', { name: 'Compact cards' });
    expect(toggle.textContent).toContain('Compact cards');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    xyflowState.setViewport.mockClear();
    act(() => {
      fireEvent.click(toggle);
    });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('canvas-viewport').dataset.overview).toBe('true');
    expect(xyflowState.lastReactFlowProps?.nodes).toMatchObject([
      { id: 'source', hidden: true },
      {
        id: 'model',
        data: { groupedSources: [{ modelId: 'model', sourceId: 'source', label: 'Orders' }] },
      },
    ]);
    expect(xyflowState.lastReactFlowProps?.edges).toMatchObject([
      { id: 'dependency', hidden: true },
    ]);
    expect(xyflowState.setViewport).not.toHaveBeenCalled();
    act(() => {
      fireEvent.click(toggle);
    });
    expect(screen.getByTestId('canvas-viewport').hasAttribute('data-overview')).toBe(false);
    expect(xyflowState.lastReactFlowProps?.edges).toEqual([
      { id: 'dependency', source: 'source', target: 'model' },
    ]);
  });

  it('restores a file source above 70% and allows folding it again from the Model', async () => {
    const source = {
      id: 'src',
      position: { x: 0, y: 0 },
      data: { name: 'Items', flowConsumers: new Set(['sales']), compactedIntoModel: 'sales' },
    };
    const model = {
      id: 'sales',
      position: { x: 400, y: 0 },
      data: { name: 'Sales', canCompactSources: true, inputResources: { resources: [] } },
    };
    const edges = [{ id: 'src-sales', source: 'src', target: 'sales' }];
    await renderViewport({
      sourceCatalogueCanvasId: 'files',
      nodesWithImpact: [source, model],
      edges,
      viewport: { x: 0, y: 0, zoom: 1 },
    });
    const toggle = screen.getByRole('button', { name: 'Compact cards' });
    const folded = [{ ...edges[0], hidden: true }];
    expect(xyflowState.lastReactFlowProps?.edges).toEqual(folded);
    act(() => {
      fireEvent.click(toggle);
    });
    act(() => {
      fireEvent.click(toggle);
    });
    expect(xyflowState.lastReactFlowProps?.edges).toEqual(edges);
    const cards = xyflowState.lastReactFlowProps?.nodes as {
      data: { inputResources: { compaction: { active: boolean; toggle: () => void } } };
    }[];
    const control = cards[1]!.data.inputResources.compaction;
    expect(control.active).toBe(false);
    act(() => control.toggle());
    expect(xyflowState.lastReactFlowProps?.edges).toEqual(folded);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
  });

  it('adds a missing requirement only when the user confirms the plan action', async () => {
    const initial = useCanvasInteractionStore.getState().executionSelectionIntent;
    const outputs = [
      { id: 'a', name: 'Quality' },
      { id: 'b', name: 'Publish' },
    ];
    const selected = [
      { ...outputs[1]!, modelId: 'b', model: 'Publish', sources: [], target: 'public.b' },
    ];
    try {
      await renderViewport({
        previewReadiness: {
          rail: 'ObservePlanRunReadiness',
          status: 'blocked',
          blockers: ['plan_integrity'],
          summary: 'Blocked',
          outputReview: {
            canvasId: 'flow',
            outputs,
            selected,
            maxParallel: 1,
            requirements: [{ publicationId: 'b', requires: ['a'] }],
            missing: ['a'],
          },
        },
      });
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'View plan' })));
      expect(useCanvasInteractionStore.getState().executionSelectionIntent).toEqual(initial);
      await act(async () =>
        fireEvent.click(screen.getByRole('button', { name: 'Add Quality to the run' }))
      );
      expect(useCanvasInteractionStore.getState().executionSelectionIntent).toMatchObject({
        mode: 'explicit',
        nodeIds: ['b', 'a'],
      });
    } finally {
      useCanvasInteractionStore.setState({ executionSelectionIntent: initial });
    }
  });

  it('stages up to three explicit outputs, cancels cleanly and applies the set only on review', async () => {
    const initial = useCanvasInteractionStore.getState().executionSelectionIntent;
    await renderViewport({
      canSelectNodes: true,
      nodesWithImpact: [{ id: 'two', data: {}, position: { x: 0, y: 0 } }],
      previewReadiness: {
        rail: 'ObservePlanRunReadiness',
        status: 'blocked',
        blockers: ['plan_integrity'],
        summary: 'Choose an output',
        diagnostic: {
          blocker: 'plan_integrity',
          message: 'Choose an output',
          outputCandidates: [
            { id: 'one', name: 'Orders' },
            { id: 'two', name: 'Items' },
            { id: 'three', name: 'Lines' },
            { id: 'four', name: 'Customers' },
          ],
        },
      },
    });
    const button = (name: string): HTMLElement => screen.getByRole('button', { name });
    const box = (name: string): HTMLInputElement =>
      screen.getByRole('checkbox', { name }) as HTMLInputElement;
    const click = async (element: Element): Promise<void> => {
      await act(async () => {
        fireEvent.click(element);
      });
    };
    const intent = (): typeof initial =>
      useCanvasInteractionStore.getState().executionSelectionIntent;
    try {
      await click(button('Choose outputs'));
      expect(button('View plan').hasAttribute('disabled')).toBe(true);
      await click(box('Orders'));
      await click(button('Cancel'));
      expect(intent()).toEqual(initial);
      await click(button('Choose outputs'));
      expect(box('Orders').checked).toBe(false);
      for (const name of ['Orders', 'Items', 'Lines']) await click(box(name));
      expect(box('Customers').disabled).toBe(true);
      await click(box('Lines'));
      expect(box('Customers').disabled).toBe(false);
      await click(box('Customers'));
      const limit = screen.getByRole('combobox', { name: 'Concurrent publications' });
      expect((limit as HTMLSelectElement).value).toBe('1');
      await act(async () => {
        fireEvent.change(limit, { target: { value: '2' } });
      });
      await click(box('Items'));
      await click(box('Customers'));
      expect(screen.queryByRole('combobox', { name: 'Concurrent publications' })).toBeNull();
      await click(box('Items'));
      await click(box('Customers'));
      const restored = screen.getByRole('combobox', { name: 'Concurrent publications' });
      expect((restored as HTMLSelectElement).value).toBe('1');
      await act(async () => {
        fireEvent.change(restored, { target: { value: '2' } });
      });
      expect(intent()).toEqual(initial);
      await click(button('View plan'));
      expect(intent()).toEqual({
        mode: 'explicit',
        nodeIds: ['one', 'two', 'four'],
        maxParallel: 2,
      });
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      useCanvasInteractionStore.setState({ executionSelectionIntent: initial });
    }
  });

  it('does not render fixed panel restore controls when side panels are hidden', async () => {
    await renderViewport();

    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons.some((button) => button.ariaLabel === 'Show explorer panel')).toBe(false);
    expect(buttons.some((button) => button.ariaLabel === 'Show inspector panel')).toBe(false);
  });

  it('localizes the React Flow accessibility surface for the active language', () => {
    expect(buildCanvasReactFlowAriaLabelConfig(resolveCanvasViewCopy('es'))).toMatchObject({
      'node.a11yDescription.default':
        'Pulsa Intro o Espacio para seleccionar un nodo. Usa las flechas para moverlo.',
      'edge.a11yDescription.default': 'Pulsa Suprimir para eliminar esta conexión.',
      'controls.ariaLabel': 'Controles del lienzo',
      'controls.zoomIn.ariaLabel': 'Acercar',
      'controls.zoomOut.ariaLabel': 'Alejar',
      'controls.fitView.ariaLabel': 'Ajustar vista',
      'minimap.ariaLabel': 'Minimapa del lienzo',
    });
  });

  it('resolves minimap color from node registry while keeping the graph canvas chrome minimal', async () => {
    const requestedCanvasPalette = '#152033';
    const normalizedCanvasPalette = normalizeCanvasPaletteId(requestedCanvasPalette);
    const expectedPaletteTokens = deriveCanvasPaletteTokens(normalizedCanvasPalette);

    await renderViewport({
      gridSize: 32,
      canvasPalette: requestedCanvasPalette,
    });

    const viewport = container.querySelector('[data-testid="canvas-viewport"]');
    const viewportStyle = (viewport as HTMLDivElement).style;
    const viewportDataset = (viewport as HTMLDivElement | null)?.dataset;

    expect(Array.from(viewport!.querySelectorAll('button'), (button) => button.ariaLabel)).toEqual([
      canvasViewCopy.canvasGraphFilterLabel,
      canvasViewCopy.canvasCompactCards,
    ]);
    expect(viewportDataset?.canvasPalette).toBe(normalizedCanvasPalette);
    expect(viewportStyle.getPropertyValue('--canvas-surface')).toBe(expectedPaletteTokens.surface);
    expect(viewportStyle.getPropertyValue('--canvas-grid')).toBe('rgba(148, 163, 184, 0.18)');
    expect(viewportStyle.getPropertyValue('--canvas-grid-gap')).toBe('32px');
    expect(xyflowState.miniMapNodeColor).toBeTypeOf('function');
    expect(xyflowState.miniMapNodeColor?.({ data: { pluginKind: 'dvt:transform' } })).toBe(
      '#22c55e'
    );
    expect(xyflowState.miniMapNodeColor?.({ data: {} })).toBe('#6b7280');
    expect(mockResolveNodeKindRegistration).toHaveBeenCalledWith('dvt:transform');
    expect(mockResolveNodeKindRegistration).toHaveBeenCalledWith('dvt:unknown');
    expect(xyflowState.lastReactFlowProps).toMatchObject({
      fitView: false,
      minZoom: 0.1,
      nodesDraggable: true,
      nodesConnectable: true,
      snapToGrid: false,
      snapGrid: [32, 32],
      ariaLabelConfig: {
        'controls.ariaLabel': 'Flow controls',
        'minimap.ariaLabel': 'Flow minimap',
      },
    });
    expect(xyflowState.controlsFitViewOptions).toEqual({ padding: 0.32, maxZoom: 0.82 });
    expect(container.querySelector('[data-testid="background"]')).toBeNull();
    expect(xyflowState.miniMapMaskColor).toBe('var(--canvas-minimap-mask)');
    expect(xyflowState.miniMapMaskStrokeColor).toBe('var(--canvas-minimap-mask-stroke)');
    const minimapDataset = (
      container.querySelector('[data-testid="minimap"]') as HTMLDivElement | null
    )?.dataset;
    expect(minimapDataset?.pannable).toBe('true');
    expect(minimapDataset?.zoomable).toBe('true');
  });

  it('centers the requested Canvas node when its minimap node is activated', async () => {
    const onNodesChange = vi.fn();
    const nodesWithImpact = [
      { id: 'orders', position: { x: 0, y: 0 }, data: {}, selected: true },
      { id: 'customers', position: { x: 3600, y: 2200 }, data: {} },
    ];
    await renderViewport({ nodesWithImpact, onNodesChange });

    expect(xyflowState.miniMapOnNodeClick).toBeTypeOf('function');
    xyflowState.miniMapOnNodeClick?.(new MouseEvent('click'), nodesWithImpact[1]!);

    expect(onNodesChange).toHaveBeenCalledWith([
      { id: 'orders', type: 'select', selected: false },
      { id: 'customers', type: 'select', selected: true },
    ]);
    expect(xyflowState.fitView).toHaveBeenCalledWith({
      nodes: [expect.objectContaining({ id: 'customers' })],
      padding: 0.5,
      maxZoom: 0.9,
      duration: 180,
    });
  });

  it('uses current nodes and capabilities through the callback captured by an empty minimap', async () => {
    const initialChanges = vi.fn();
    await renderViewport({
      nodesWithImpact: [],
      canSelectNodes: false,
      onNodesChange: initialChanges,
    });
    const retainedClick = xyflowState.miniMapOnNodeClick!;
    const target = { id: 'later-node', position: { x: 2400, y: 1200 }, data: {} };
    const currentChanges = vi.fn();
    await renderViewport({
      nodesWithImpact: [target],
      canSelectNodes: true,
      onNodesChange: currentChanges,
    });

    retainedClick(new MouseEvent('click'), target);
    expect(currentChanges).toHaveBeenCalledWith([
      { id: target.id, type: 'select', selected: true },
    ]);
    expect(initialChanges).not.toHaveBeenCalled();
    expect(xyflowState.fitView).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nodes: [expect.objectContaining({ id: target.id, position: target.position })],
      })
    );

    currentChanges.mockClear();
    const movedTarget = { ...target, position: { x: 4800, y: 2400 } };
    await renderViewport({
      nodesWithImpact: [movedTarget],
      canSelectNodes: false,
      onNodesChange: currentChanges,
    });
    retainedClick(new MouseEvent('click'), target);
    expect(currentChanges).not.toHaveBeenCalled();
    expect(xyflowState.fitView).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nodes: [expect.objectContaining({ id: target.id, position: movedTarget.position })],
      })
    );
  });

  it('keeps drop coordinates in an empty Flow and reveals only a clipped new card once', async () => {
    const doc = { sourceCatalogueCanvasId: 'live-flow' };
    await renderViewport({ ...doc, nodesWithImpact: [] });
    const pane = container.querySelector('[data-slot="canvas-viewport-context-surface"]')!;
    Object.defineProperties(pane, { clientWidth: { value: 1081 }, clientHeight: { value: 800 } });
    const measured = { width: 384, height: 110 };
    const first = { id: 'customers', data: {}, position: { x: 120, y: 100 }, measured };
    const other = { ...first, id: 'orders', position: { x: 120, y: 340 } };
    const next = { ...first, id: 'sales', position: { x: 1030, y: 400 } };
    placed(first.id);
    await renderViewport({ ...doc, nodesWithImpact: [first] });
    expect(xyflowState.fitView).not.toHaveBeenCalled();
    placed(other.id);
    await renderViewport({ ...doc, nodesWithImpact: [first, other] });
    expect(xyflowState.setViewport).not.toHaveBeenCalled();
    const pan = xyflowState.lastReactFlowProps?.onMoveStart as (event: Event) => void;
    pan(new Event('pointerdown'));
    placed(next.id);
    await renderViewport({
      ...doc,
      nodesWithImpact: [first, other, { ...next, measured: undefined }],
    });
    expect(xyflowState.setViewport).not.toHaveBeenCalled();
    await renderViewport({ ...doc, nodesWithImpact: [first, other, next] });
    expect(xyflowState.setViewport).toHaveBeenCalledExactlyOnceWith(
      { x: 1081 - (1030 + 384 + 8), y: 0, zoom: 1 },
      { duration: 0 }
    );
    await renderViewport({
      ...doc,
      nodesWithImpact: [first, other, { ...next, data: { label: 'renamed' } }],
    });
    expect(xyflowState.setViewport).toHaveBeenCalledOnce();
  });

  it('keeps already visible inputs together with a model created at the far edge', async () => {
    const doc = { sourceCatalogueCanvasId: 'auto-flow' };
    await renderViewport({ ...doc, nodesWithImpact: [] });
    const pane = container.querySelector('[data-slot="canvas-viewport-context-surface"]')!;
    Object.defineProperties(pane, { clientWidth: { value: 1081 }, clientHeight: { value: 800 } });
    const measured = { width: 384, height: 110 };
    const input = { id: 'customers', data: {}, position: { x: 120, y: 100 }, measured };
    const model = { ...input, id: 'sales', position: { x: 1030, y: 400 } };
    placed(input.id);
    await renderViewport({ ...doc, nodesWithImpact: [input] });
    placed(model.id);
    await renderViewport({ ...doc, nodesWithImpact: [input, model] });
    expect(xyflowState.setViewport).toHaveBeenCalledOnce();
    const [camera] = xyflowState.setViewport.mock.calls[0]!;
    expect(camera.zoom).toBeGreaterThanOrEqual(0.7);
    expect(camera.x + (input.position.x - 8) * camera.zoom).toBeGreaterThanOrEqual(0);
    expect(camera.x + (model.position.x + measured.width + 8) * camera.zoom).toBeLessThanOrEqual(
      1081
    );
  });

  it('discards a delayed placement when switching to another Flow with the same id', async () => {
    await renderViewport({ sourceCatalogueCanvasId: 'a', nodesWithImpact: [] });
    placed('local');
    const card = {
      id: 'local',
      data: {},
      position: { x: 980, y: 100 },
      measured: { width: 384, height: 110 },
    };
    await renderViewport({ sourceCatalogueCanvasId: 'b', nodesWithImpact: [card] });
    expect(xyflowState.fitView).toHaveBeenCalledOnce();
    expect(xyflowState.setViewport).not.toHaveBeenCalled();
  });

  it('frames compact groups once, without waiting for hidden origins to be measured', async () => {
    const source = { id: 'origin', position: { x: 0, y: 0 }, data: {}, hidden: true };
    const model = {
      id: 'model',
      position: { x: 400, y: 0 },
      data: {},
      measured: { width: 320, height: 90 },
    };
    const props = { sourceCatalogueCanvasId: 'folded' };
    await renderViewport({ ...props, nodesWithImpact: [source] });
    expect(xyflowState.fitView).not.toHaveBeenCalled();
    await renderViewport({ ...props, nodesWithImpact: [source, model] });
    expect(xyflowState.fitView).toHaveBeenCalledExactlyOnceWith({ padding: 0.32, maxZoom: 0.82 });
    await renderViewport({
      ...props,
      nodesWithImpact: [{ ...source, hidden: false, measured: model.measured }, model],
    });
    expect(xyflowState.fitView).toHaveBeenCalledTimes(1);
  });

  it('keeps the graph surface mounted and fits only the newly opened document', async () => {
    await renderViewport({ sourceCatalogueCanvasId: 'orders' });
    const surface = screen.getByTestId('canvas-viewport');
    const node = { id: 'item', position: { x: 120, y: 80 }, data: {} };
    const sales = {
      sourceCatalogueCanvasId: 'sales',
      nodesWithImpact: [{ ...node, measured: { width: 384, height: 170 } }],
    };
    await renderViewport({ sourceCatalogueCanvasId: 'sales', nodesWithImpact: [node] });
    expect(screen.getByTestId('canvas-viewport')).toBe(surface);
    expect(xyflowState.fitView).not.toHaveBeenCalled();
    await renderViewport(sales);
    expect(xyflowState.fitView).toHaveBeenCalledTimes(1);
    await renderViewport(sales);
    await renderViewport({
      ...sales,
      sourceCatalogueCanvasId: 'items',
      viewport: { x: 8, y: 9, zoom: 1 },
    });
    expect(xyflowState.fitView).toHaveBeenCalledTimes(1);
    expect(xyflowState.setViewport).toHaveBeenCalledWith({ x: 8, y: 9, zoom: 1 }, { duration: 0 });
  });

  it.each(['onZoomIn', 'onZoomOut', 'onFitView'] as const)(
    'remembers %s once and ignores later search moves',
    async (control) => {
      const viewport = { x: -240, y: 88, zoom: 1.28 };
      const onViewportChange = vi.fn();
      const props = { sourceCatalogueCanvasId: 'sales', onViewportChange };
      await renderViewport(props);
      const end = xyflowState.lastReactFlowProps?.onMoveEnd as (
        event: null,
        value: typeof viewport
      ) => void;
      xyflowState.controls[control]?.();
      end(null, viewport);
      end(null, { x: 10, y: 15, zoom: 1 });
      expect(onViewportChange).toHaveBeenCalledExactlyOnceWith(viewport);
      await renderViewport({ ...props, viewport });
      xyflowState.setViewport.mockClear();
      await renderViewport({ ...props, viewport });
      expect(xyflowState.setViewport).not.toHaveBeenCalled();
    }
  );

  it('observes the whole dock for automatic framing while Properties shares its width', async () => {
    const observe = watchResizeTargets();
    try {
      await renderViewport({
        sourceCatalogueCanvasId: 'orders',
        wrapInspector: (surface) => (
          <div data-testid="dock" data-canvas-inspector-dock="">
            {surface}
          </div>
        ),
        nodesWithImpact: [
          { id: 'a', position: { x: 10, y: 20 }, data: {}, measured: { width: 320, height: 140 } },
        ],
      });
      expect(observe).toHaveBeenCalledWith(screen.getByTestId('dock'));
      expect(observe).not.toHaveBeenCalledWith(screen.getByTestId('canvas-viewport'));
      expect(xyflowState.fitView).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  function watchResizeTargets(): ReturnType<typeof vi.fn> {
    const observe = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = observe;
        disconnect = vi.fn();
      }
    );
    return observe;
  }

  it('does not register resize auto-fit for a deliberately clipped document', async () => {
    const observe = watchResizeTargets();
    try {
      await renderViewport({
        sourceCatalogueCanvasId: 'orders',
        viewport: { x: -480, y: 0, zoom: 1.28 },
        nodesWithImpact: [
          {
            id: 'clipped',
            data: {},
            position: { x: 0, y: 0 },
            measured: { width: 320, height: 140 },
          },
        ],
      });
      expect(observe).not.toHaveBeenCalledWith(screen.getByTestId('canvas-viewport'));
      expect(xyflowState.fitView).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('restores a persisted viewport instead of forcing fitView', async () => {
    await renderViewport({
      viewport: { x: 120, y: 48, zoom: 0.68 },
    });

    expect(xyflowState.lastReactFlowProps).toMatchObject({
      fitView: false,
      defaultViewport: { x: 120, y: 48, zoom: 0.68 },
    });
    expect(xyflowState.setViewport).toHaveBeenCalledWith(
      { x: 120, y: 48, zoom: 0.68 },
      { duration: 0 }
    );
  });

  it('keeps read-only nodes movable and inspectable without enabling semantic graph edits', async () => {
    const onNodesChange = vi.fn();
    await renderViewport({
      canEditEdges: false,
      canMoveNodes: true,
      canSelectNodes: true,
      onNodesChange,
    });

    expect(xyflowState.lastReactFlowProps).toMatchObject({
      nodesDraggable: true,
      nodesConnectable: false,
      nodesFocusable: true,
      edgesFocusable: false,
      elementsSelectable: true,
      deleteKeyCode: null,
      disableKeyboardA11y: false,
      onNodesChange: expect.any(Function),
      onEdgesChange: undefined,
      onConnect: undefined,
      onReconnect: undefined,
      edgesReconnectable: false,
    });
    const move = { type: 'position' as const, id: 'read-only-node', position: { x: 42, y: 35 } };
    const update = xyflowState.lastReactFlowProps?.onNodesChange as typeof onNodesChange;
    act(() => {
      update([move]);
    });
    expect(onNodesChange.mock.calls).toEqual([[[move]]]);
  });

  it('suspends global node deletion while a contextual workbench owns keyboard input', async () => {
    await renderViewport({
      canEditEdges: true,
      externalNodeSurfaceActive: true,
    });

    expect(xyflowState.lastReactFlowProps).toMatchObject({
      deleteKeyCode: null,
    });
  });

  it('allows the platform Delete key to remove the current editable selection', async () => {
    await renderViewport({ canEditEdges: true });

    expect(xyflowState.lastReactFlowProps).toMatchObject({
      elementsSelectable: true,
      edgesFocusable: true,
      deleteKeyCode: ['Backspace', 'Delete'],
    });
  });

  it('uses left-button pan without alternate pointer modes and retains Shift card selection', async () => {
    await renderViewport();

    expect(xyflowState.lastReactFlowProps).toMatchObject({
      multiSelectionKeyCode: 'Shift',
      selectNodesOnDrag: true,
      panOnDrag: [0],
      panActivationKeyCode: null,
      selectionOnDrag: false,
      selectionKeyCode: null,
    });
  });

  it('uses one governed CSS grid layer for visibility, color, size, and snap policy', async () => {
    await renderViewport({
      gridSize: 16,
      canvasGridVisible: true,
      canvasGridColor: '#f97316',
      canvasSnapToGrid: true,
    });

    const viewport = container.querySelector(
      '[data-testid="canvas-viewport"]'
    ) as HTMLDivElement | null;

    expect(container.querySelector('[data-testid="background"]')).toBeNull();
    expect(viewport?.style.getPropertyValue('--canvas-grid')).toBe('rgba(249, 115, 22, 0.18)');
    expect(viewport?.style.getPropertyValue('--canvas-grid-gap')).toBe('16px');
    expect(xyflowState.lastReactFlowProps).toMatchObject({
      snapToGrid: true,
      snapGrid: [16, 16],
      nodesDraggable: true,
    });
  });

  it('can hide the canvas grid without disabling node dragging', async () => {
    await renderViewport({
      canvasGridVisible: false,
      canvasSnapToGrid: true,
    });

    const viewport = container.querySelector(
      '[data-testid="canvas-viewport"]'
    ) as HTMLDivElement | null;

    expect(container.querySelector('[data-testid="background"]')).toBeNull();
    expect(viewport?.style.getPropertyValue('--canvas-grid')).toBe('transparent');
    expect(xyflowState.lastReactFlowProps).toMatchObject({
      snapToGrid: true,
      nodesDraggable: true,
    });
  });

  it('targets the visible reflowed model instead of the hidden source underneath it', async () => {
    const resolve = vi.fn(() => ['inner_join']);
    const source = {
      id: 'drag',
      position: { x: 600, y: 0 },
      measured: { width: 100, height: 72 },
      data: {},
    };
    const target = {
      ...source,
      id: 'target',
      position: { x: 0, y: 140 },
      data: { groupedSources: [], resolveAlgebraicCompositionOperations: resolve },
    };
    const above = {
      ...source,
      id: 'above',
      position: { x: 0, y: 0 },
      measured: { width: 320, height: 248 },
    };
    const hidden = { ...source, id: 'hidden', position: { x: 0, y: 272 }, hidden: true };
    await renderViewport({ nodesWithImpact: [source, above, hidden, target] });
    const rendered = xyflowState.lastReactFlowProps
      ?.nodes as CanvasViewportProps['nodesWithImpact'];
    expect(rendered[3]?.position.y).toBe(272);
    const drag = xyflowState.lastReactFlowProps?.onNodeDrag as ReactFlowNodeDragCallback;
    const moved = { ...source, position: { x: 0, y: 272 } };
    act(() => {
      drag({}, moved, [moved]);
    });
    expect(resolve).toHaveBeenCalledWith({ sourceNodeId: 'drag', targetNodeId: 'target' });
  });

  it('keeps algebraic drag completion on the existing command path exactly once', async () => {
    const onNodeDragStop = vi.fn();
    const onComposeCanvasNodes = vi.fn();
    const source = {
      id: 'source',
      position: { x: 80, y: 0 },
      measured: { width: 100, height: 100 },
      data: {},
      type: 'dbtNode',
    } as CanvasViewportProps['nodesWithImpact'][number];
    const target = {
      id: 'target',
      position: { x: 100, y: 0 },
      measured: { width: 100, height: 100 },
      data: {
        resolveAlgebraicCompositionOperations: vi.fn(() => ['inner_join']),
        onComposeCanvasNodes,
      },
      type: 'dbtNode',
    } as CanvasViewportProps['nodesWithImpact'][number];

    await renderViewport({
      nodesWithImpact: [source, target],
      onNodeDragStop,
    });

    const reactFlowOnNodeDrag = xyflowState.lastReactFlowProps?.onNodeDrag as
      ReactFlowNodeDragCallback | undefined;
    const reactFlowOnNodeDragStop = xyflowState.lastReactFlowProps?.onNodeDragStop as
      ReactFlowNodeDragCallback | undefined;

    act(() => {
      reactFlowOnNodeDrag?.({}, source, [source]);
    });
    act(() => {
      reactFlowOnNodeDragStop?.({}, source, [source]);
    });

    expect(onNodeDragStop).toHaveBeenCalledTimes(1);
    expect(onComposeCanvasNodes).toHaveBeenCalledTimes(1);
    expect(onComposeCanvasNodes).toHaveBeenCalledWith({
      sourceNodeId: 'source',
      targetNodeId: 'target',
      operation: 'inner_join',
    });
  });

  it('acknowledges imported catalogue entries without fitting or mutating the graph', async () => {
    const props = buildCanvasViewportProps({
      nodesWithImpact: [
        { id: 'src_erp_orders', position: { x: 0, y: 0 }, data: {}, type: 'dbtNode' },
        { id: 'src_erp_customers', position: { x: 240, y: 0 }, data: {}, type: 'dbtNode' },
      ] as CanvasViewportProps['nodesWithImpact'],
      importedNodeFocusIds: ['src_erp_orders', 'src_erp_customers'],
      sourceCatalogue: [
        {
          id: 'src_erp_orders',
          name: 'Orders',
          pluginId: 'dvt',
          kind: 'dvt:source',
          role: 'input',
          status: 'idle',
          tags: [],
        },
      ],
      onImportedNodeFocusComplete: vi.fn(),
    });

    await renderViewport(props);

    expect(xyflowState.fitView).not.toHaveBeenCalled();
    expect(props.onNodesChange).not.toHaveBeenCalled();
    expect(props.onImportedNodeFocusComplete).toHaveBeenCalledTimes(1);
  });
});
