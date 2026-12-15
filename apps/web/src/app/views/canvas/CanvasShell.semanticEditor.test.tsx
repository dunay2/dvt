// @vitest-environment jsdom
/** Open and inspect a Model without mutating or requesting its data. */
import { act } from 'react';
import { useUiLayoutStore } from '../../stores/uiLayoutStore';
import { fireEvent, within } from '@testing-library/dom';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { buildSemanticWorkbenchFixture } from '../../labs/semanticWorkbenchFixture';
import { buildCanvasShellProps, getCanvasShellState } from './CanvasShell.testHarness';
import { buildCanvasShellPanels } from './canvasShellPanelsBuilder';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasShellPanels } from './canvasShell.types';
import { projectCanvasCanonicalGraphEditing } from './canvasCanonicalGraphEditing';
import { createCanvasRelationalAuthoringDraft } from './canvasRelationalAuthoringDraft';
import { createModelOutputDependencyFixture } from './canvasModelOutputDependency.test-support';
import { indexSubstraitRelations } from '@dvt/substrait-analysis';
import { useOperationalDrawerContributionStore } from '../../components/shell/operationalDrawerContributionStore';
import { useCanvasWorkspaceMenuContributionStore } from './canvasWorkspaceMenuContributionStore';
import {
  setupSemanticEditorShell,
  harness,
  navigation,
  mountModel,
  readModelInputs,
} from './CanvasShell.semanticEditor.test-support';

function modelPanels(
  nodes: readonly CanonicalNode[],
  inspectorNode: CanonicalNode | null,
  canMutate: boolean,
  onApplyNodeDraft: Mock
): CanvasShellPanels {
  const defaults = buildCanvasShellProps();
  return buildCanvasShellPanels({
    panelState: {
      inspectorNode,
      inspectorTarget: null,
      inspectorPreferredTabId: defaults.panels.inspectorPreferredTabId,
      inspectorPreferredTabRequestId: defaults.panels.inspectorPreferredTabRequestId,
      inspectorGraphNodes: [...nodes],
      inspectorGraphEdges: [...defaults.panels.inspectorGraphEdges],
      canEditInspectorNode: false,
      applyNodeDraft: onApplyNodeDraft,
      applyInspectorNodeDraft: vi.fn(),
      setInstanceSource: vi.fn(),
      activeRunId: defaults.panels.activeRunId,
      registeredPlugins: new Set(defaults.panels.registeredPlugins),
      runtimeCapabilities: undefined,
      importedNodeFocusIds: [...defaults.panels.importedNodeFocusIds],
      executionEnvironmentOptions: [...defaults.panels.executionEnvironmentOptions],
    },
    userPermissions: {
      ...defaults.panels.userPermissions,
      canEditEdges: canMutate,
      canPersistGraphDraft: canMutate,
      canManagePlugins: false,
      canManageRBAC: false,
    },
    routePresentation: {
      workspaceScope: {
        tenantId: 'tenant',
        projectId: 'project',
        environmentId: 'dev',
        targetAdapter: 'temporal',
      },
      canvasDocument: defaults.panels.activeCanvas,
      canvasDocuments: [...defaults.panels.canvasDocuments],
      activeCanvasId: defaults.panels.activeCanvasId,
      availableCanvasKinds: [],
    },
  });
}

describe('Canvas Model inspection', () => {
  setupSemanticEditorShell();
  it.each(['none', 'closed', 'unplaced', 'other'] as const)(
    'opens a placed pending Model independently of the %s Inspector',
    async (inspected) => {
      // Properties' stricter target guard previously disabled a valid saved Model draft.
      const fixture = await createModelOutputDependencyFixture();
      const editable = projectCanvasCanonicalGraphEditing(fixture.consumerDocument, [
        fixture.producer.id,
        fixture.right.id,
      ])!;
      const indexed = indexSubstraitRelations(fixture.consumerDocument);
      if (!indexed.ok) throw indexed.error;
      const definition = {
        ...fixture.consumer,
        metadata: {
          relationalAuthoringDraft: createCanvasRelationalAuthoringDraft({
            ...editable,
            outputRelationId: indexed.index.rootId,
            positions: new Map(),
          }),
        },
      };
      const placed = { ...definition, id: 'placed-pending-model', definitionId: definition.id };
      const other = { ...definition, id: 'other-unplaced-model' };
      const onApplyNodeDraft = vi.fn(() => ({ outcome: 'no_changes' }) as const);
      const panels = modelPanels(
        [fixture.source, fixture.producer, fixture.right, definition, placed, other],
        inspected === 'none' ? null : inspected === 'other' ? other : definition,
        true,
        onApplyNodeDraft
      );
      await harness.render({
        layout: { inspectorPanelVisible: inspected !== 'closed' && inspected !== 'none' },
        panels: {
          ...panels,
          inspectorGraphEdges: fixture.edges.map((edge) =>
            edge.targetId === definition.id ? { ...edge, targetId: placed.id } : edge
          ),
        },
        graph: {
          nodesWithImpact: [
            {
              id: placed.id,
              position: { x: 200, y: 140 },
              type: 'dbtNode',
              data: { ...placed, pluginKind: placed.kind },
            },
          ],
        },
      });
      const data = (
        getCanvasShellState().canvasViewportProps?.nodesWithImpact as Array<{
          data: { onOpenNode?: () => void };
        }>
      )[0]!.data;
      await act(async () => {
        data.onOpenNode?.();
      });
      const editor = requireModelShellElement(
        harness.container.querySelector('[data-slot="canvas-model-editor"]'),
        'editor'
      );
      expect(editor.querySelector('[data-slot="canvas-relational-tree-unavailable"]')).toBeNull();
      expect(
        editor.querySelector('[data-slot="canvas-relational-tree-block-canvas"]')
      ).not.toBeNull();
      expect(editor.textContent).toContain('INNER JOIN');
      const inputs = readModelInputs();
      const sources = [
        ...inputs.querySelectorAll<HTMLButtonElement>(
          '[data-slot="canvas-relational-tree-source"]'
        ),
      ];
      expect(sources).toHaveLength(2);
      expect(sources.every((source) => source.draggable)).toBe(true);
      expect(panels.inspectorAuthoring.canEditNode).toBe(false);
      expect(onApplyNodeDraft).not.toHaveBeenCalled();
    }
  );

  it.each([
    { placed: false, canMutate: false },
    { placed: false, canMutate: true },
    { placed: true, canMutate: false },
  ])(
    'keeps a Model workspace readonly when target admission rejects (placed: $placed, graph writable: $canMutate)',
    async ({ placed, canMutate }) => {
      const fixture = buildSemanticWorkbenchFixture();
      const onApplyNodeDraft = vi.fn(() => ({ outcome: 'no_changes' }) as const);
      const panels = modelPanels(
        [...fixture.sources, fixture.transform],
        fixture.transform,
        canMutate,
        onApplyNodeDraft
      );
      // A graph command grant alone must not make an unplaced Properties target editable.
      await harness.render({
        layout: { inspectorPanelVisible: true },
        panels: {
          ...panels,
          inspectorGraphEdges: fixture.edges,
          relationalTreeAuthoring: { canEditNode: canMutate, onApplyNodeDraft },
        },
        graph: {
          nodesWithImpact: placed
            ? [
                {
                  id: fixture.transform.id,
                  position: { x: 200, y: 140 },
                  data: { ...fixture.transform, pluginKind: fixture.transform.kind },
                },
              ]
            : [],
        },
      });
      const pencil = harness.container.querySelector<HTMLButtonElement>(
        '[data-slot="canvas-open-semantic-editor"]'
      )!;
      expect(pencil).not.toBeNull();
      await act(async () => {
        pencil.click();
      });
      const editor = requireModelShellElement(
        harness.container.querySelector('[data-slot="canvas-model-editor"]'),
        'editor'
      );
      expect(editor).not.toBeNull();
      expect(
        editor.querySelector('[data-slot="canvas-relational-tree-inspection"]')
      ).not.toBeNull();
      const inputs = readModelInputs();
      const sources = [
        ...inputs.querySelectorAll<HTMLButtonElement>(
          '[data-slot="canvas-relational-tree-source"]'
        ),
      ];
      expect(sources).toHaveLength(3);
      expect(sources.every((source) => !source.draggable)).toBe(true);
      expect(editor.querySelector('[data-slot="canvas-relational-tree-apply"]')).toBeNull();
      expect(onApplyNodeDraft).not.toHaveBeenCalled();
    }
  );
  it('closes only Code while preserving the retained Model without preview or Apply', async () => {
    const { data, fixture, previewTransformRows, onApplyNodeDraft } = await mountModel();
    await act(async () => data.onOpenNode?.(fixture.transform.id));
    const editor = requireModelShellElement(
      harness.container.querySelector('[data-slot="canvas-model-editor"]'),
      'editor'
    );
    const model = navigation.querySelector<HTMLButtonElement>(
      '[data-slot="canvas-model-main-tab"]'
    )!;
    await act(async () =>
      useCanvasWorkspaceMenuContributionStore.getState().contribution?.onOpenProjectCode?.()
    );
    const code = navigation.querySelector<HTMLButtonElement>('[data-slot="canvas-code-main-tab"]')!;
    expect(code.getAttribute('aria-selected')).toBe('true');
    await act(async () =>
      fireEvent.click(navigation.querySelector('[data-slot="canvas-code-tab-close"]')!)
    );
    expect(
      navigation.querySelector('[data-slot="canvas-workspace-tab"]')?.getAttribute('aria-selected')
    ).toBe('true');
    expect(navigation.querySelector('[data-slot="canvas-code-main-tab"]')).toBeNull();
    expect(
      harness.container.querySelector('[data-slot="canvas-code-workspace-surface"]')
    ).toBeNull();
    expect(navigation.querySelector('[data-slot="canvas-model-main-tab"]')).toBe(model);
    expect(harness.container.querySelector('[data-slot="canvas-model-editor"]')).toBe(editor);
    expect(editor.closest('[inert]')).not.toBeNull();
    await act(async () => {
      // A real pointer gesture moves focus before the pending Code-close frame can restore Canvas.
      fireEvent.mouseDown(model, { button: 0 });
      model.focus();
      fireEvent.mouseUp(model, { button: 0 });
      fireEvent.click(model, { button: 0 });
    });
    expect(model.getAttribute('aria-selected')).toBe('true');
    expect(editor.closest('[inert]')).toBeNull();
    await act(async () =>
      useCanvasWorkspaceMenuContributionStore.getState().contribution?.onOpenProjectCode?.()
    );
    expect(navigation.querySelectorAll('[data-slot="canvas-code-main-tab"]')).toHaveLength(1);
    expect(navigation.querySelector('[data-slot="canvas-code-main-tab"]')).not.toBe(code);
    expect(navigation.querySelector('[data-slot="canvas-model-main-tab"]')).toBe(model);
    expect(harness.container.querySelector('[data-slot="canvas-model-editor"]')).toBe(editor);
    expect(previewTransformRows).not.toHaveBeenCalled();
    expect(onApplyNodeDraft).not.toHaveBeenCalled();
  });
  it.each([false, true])('hands off entry focus unless the user moved it (%s)', async (moved) => {
    const { data, fixture } = await mountModel();
    const frames: FrameRequestCallback[] = [];
    const schedule = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    const opener = document.createElement('button');
    document.body.append(opener);
    try {
      opener.focus();
      await act(async () => data.onOpenNode?.(fixture.transform.id));
      const editor = requireModelShellElement(
        harness.container.querySelector<HTMLElement>('[data-slot="canvas-model-editor"]'),
        'editor'
      );
      const modelTab = navigation.querySelector<HTMLButtonElement>(
        '[data-slot="canvas-model-main-tab"]'
      )!;
      if (moved) await act(async () => modelTab.focus());
      await act(async () => frames.splice(0).forEach((callback) => callback(0)));
      expect(document.activeElement).toBe(moved ? modelTab : editor);
      await act(async () =>
        navigation.querySelector<HTMLButtonElement>('[data-slot="canvas-model-tab-close"]')!.click()
      );
      await act(async () => frames.splice(0).forEach((callback) => callback(0)));
      expect(document.activeElement).toBe(opener);
    } finally {
      schedule.mockRestore();
      opener.remove();
    }
  });
  it('opens only the model workspace and leaves existing data results in the drawer', async () => {
    const { data, fixture, previewTransformRows, onApplyNodeDraft } = await mountModel();
    await act(async () => data.onOpenNode?.(fixture.transform.id));
    const editor = requireModelShellElement(
      harness.container.querySelector('[data-slot="canvas-model-editor"]'),
      'editor'
    );
    expect(
      useOperationalDrawerContributionStore
        .getState()
        .contribution?.tabs.some((tab) => tab.id.startsWith('sql:'))
    ).toBe(false);
    expectModelEditorDrawerIsolation(harness.container, editor);
    expect(
      useOperationalDrawerContributionStore
        .getState()
        .contribution?.tabs.find((tab) => tab.id === 'data:operation')?.content
    ).toBeDefined();
    expect(harness.container.querySelector('[data-slot="canvas-model-editor"]')).toBe(editor);
    expect(previewTransformRows).not.toHaveBeenCalled();
    expect(onApplyNodeDraft).not.toHaveBeenCalled();
  });
  it('uses shared keyboard navigation between Canvas, Code and the retained named model', async () => {
    const frames: FrameRequestCallback[] = [];
    const schedule = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    try {
      const { data, fixture, previewTransformRows, onApplyNodeDraft } = await mountModel();
      const canvas = navigation.querySelector<HTMLButtonElement>(
        '[data-slot="canvas-workspace-tab"]'
      )!;
      const canvasPanel = readWorkbenchPanelForTab(canvas);
      const viewport = requireModelShellElement(
        harness.container.querySelector('[data-testid="canvas-viewport"]'),
        'viewport'
      );
      const activityRail = within(harness.container).getByRole('navigation', {
        name: 'Navigation',
      });
      await act(async () =>
        fireEvent.click(within(harness.container).getByRole('link', { name: 'Git' }))
      );
      await act(async () => data.onOpenNode?.(fixture.transform.id));
      const model = navigation.querySelector<HTMLButtonElement>(
        '[data-slot="canvas-model-main-tab"]'
      )!;
      const modelPanel = readWorkbenchPanelForTab(model);
      const code = navigation.querySelector<HTMLButtonElement>(
        '[data-slot="canvas-code-main-tab"]'
      )!;
      let codePanel: HTMLElement | undefined;
      let codeEditor: Element | null | undefined;
      expectModelCloseControl(model, modelPanel, harness.container);
      await act(async () => model.focus());
      for (const [key, target] of [
        ['Home', canvas],
        ['End', model],
        ['ArrowLeft', code],
        ['ArrowLeft', canvas],
        ['ArrowRight', code],
        ['ArrowRight', model],
        ['Home', canvas],
      ] as const) {
        await act(async () => {
          fireEvent.keyDown(document.activeElement!, { key });
          await new Promise((resolve) => setTimeout(resolve, 0));
        });
        await act(async () => frames.splice(0).forEach((callback) => callback(0)));
        expect(document.activeElement).toBe(target);
        expect(target.getAttribute('aria-selected')).toBe('true');
        const activePanel = readWorkbenchPanelForTab(target);
        expect(activePanel.getAttribute('aria-hidden')).toBe('false');
        expect(activePanel.hasAttribute('inert')).toBe(false);
        const visibleRails = within(harness.container).queryAllByRole('navigation', {
          name: 'Navigation',
        });
        expect(visibleRails).toHaveLength(1);
        expect(visibleRails[0]).toBe(activityRail);
        expect(activityRail.closest('[hidden], [inert], [aria-hidden="true"]')).toBeNull();
        if (target === model) {
          const canvasEntry = within(harness.container).getByRole('link', { name: 'Canvas' });
          expect(modelPanel.contains(canvasEntry)).toBe(false);
          expect(canvasEntry.closest('[hidden], [inert], [aria-hidden="true"]')).toBeNull();
          await act(async () => {
            useUiLayoutStore.getState().dispatchCanvasExplorer({ type: 'collapse' });
            fireEvent.click(canvasEntry);
          });
          expect(model.getAttribute('aria-selected')).toBe('false');
          expect(canvas.getAttribute('aria-selected')).toBe('true');
          expect(modelPanel.getAttribute('aria-hidden')).toBe('true');
          expect(canvasEntry.getAttribute('aria-expanded')).toBe('true');
          expect(readWorkbenchPanelForTab(model)).toBe(modelPanel);
          await act(async () => {
            fireEvent.mouseDown(model, { button: 0 });
            model.focus();
          });
          expect(model.getAttribute('aria-selected')).toBe('true');
          expect(modelPanel.getAttribute('aria-hidden')).toBe('false');
          expect(readWorkbenchPanelForTab(model)).toBe(modelPanel);
        }
        if (target === code) {
          codePanel ??= activePanel;
          codeEditor ??= activePanel.querySelector('[data-testid="sql-context-workbench"]');
          expect(activePanel).toBe(codePanel);
          expect(activePanel.querySelector('[data-testid="sql-context-workbench"]')).toBe(
            codeEditor
          );
        }
        expectInactiveWorkbenchPanels([canvasPanel, modelPanel, codePanel], activePanel);
      }
      await act(async () =>
        navigation.querySelector<HTMLButtonElement>('[data-slot="canvas-model-tab-close"]')!.click()
      );
      expect(readWorkbenchPanelForTab(canvas)).toBe(canvasPanel);
      expect(harness.container.querySelector('[data-testid="canvas-viewport"]')).toBe(viewport);
      expect(document.getElementById(modelPanel.id)).toBeNull();
      expect(previewTransformRows).not.toHaveBeenCalled();
      expect(onApplyNodeDraft).not.toHaveBeenCalled();
    } finally {
      schedule.mockRestore();
    }
  });

  it('does not expose an orphan tab panel without an active Canvas', async () => {
    await harness.render({ panels: { activeCanvas: null, activeCanvasId: null } });
    expect(navigation.querySelector('[role="tab"]')).toBeNull();
    expect(harness.container.querySelector('[role="tabpanel"]')).toBeNull();
  });
  it.each(['Canvas', 'Model'] as const)(
    'rejects a late Code admission after a newer %s selection',
    async (destination) => {
      let settle!: (accepted: boolean) => void;
      const admission = new Promise<boolean>((resolve) => {
        settle = resolve;
      });
      const { data, fixture, previewTransformRows, onApplyNodeDraft } = await mountModel(false, {
        workspaceCommands: { onOpenProjectCode: () => admission },
        layout: {
          contextualWorkbench: {
            id: 'project-code',
            title: 'Project files',
            closeLabel: 'Close',
            panel: <div>Existing authority-owned Code</div>,
            requestClose: async () => true,
          },
        },
      });
      await act(async () => data.onOpenNode?.(fixture.transform.id));
      const editor = requireModelShellElement(
        harness.container.querySelector('[data-slot="canvas-model-editor"]'),
        'editor'
      );
      const code = navigation.querySelector<HTMLButtonElement>(
        '[data-slot="canvas-code-main-tab"]'
      )!;
      await act(async () => fireEvent.mouseDown(code, { button: 0, ctrlKey: false }));
      const target = navigation.querySelector<HTMLButtonElement>(
        destination === 'Canvas'
          ? '[data-slot="canvas-workspace-tab"]'
          : '[data-slot="canvas-model-main-tab"]'
      )!;
      await act(async () => fireEvent.mouseDown(target, { button: 0, ctrlKey: false }));
      await act(async () => settle(true));
      expect(target.getAttribute('aria-selected')).toBe('true');
      expect(code.getAttribute('aria-selected')).toBe('false');
      expect(harness.container.querySelector('[data-slot="canvas-model-editor"]')).toBe(editor);
      expect(editor.closest('[inert]') != null).toBe(destination === 'Canvas');
      expect(previewTransformRows).not.toHaveBeenCalled();
      expect(onApplyNodeDraft).not.toHaveBeenCalled();
    }
  );
  it('selects without navigation or queries, then opens the full-width editor on double-click', async () => {
    const { data, fixture, onSelectNode, previewTransformRows } = await mountModel();
    await act(async () => data.onSelectNode?.(fixture.transform.id));
    expect(onSelectNode).toHaveBeenCalledOnce();
    expect(harness.container.querySelector('[data-slot="canvas-model-editor"]')).toBeNull();
    await act(async () => data.onOpenNode?.(fixture.transform.id));
    expect(harness.container.querySelector('[data-slot="canvas-model-editor"]')).not.toBeNull();
    expect(getCanvasShellState().canvasViewportProps?.externalNodeSurfaceActive).toBe(true);
    expect(harness.container.querySelectorAll('[data-slot="canvas-model-view-tab"]')).toHaveLength(
      0
    );
    expect(previewTransformRows).not.toHaveBeenCalled();
    const toolbar = requireModelShellElement(
      harness.container.querySelector('[data-slot="canvas-model-toolbar"]'),
      'toolbar'
    );
    expect(toolbar.querySelectorAll('[role="tab"]')).toHaveLength(0);
    expect(toolbar.textContent).not.toContain('Semantic editor');
    expect(navigation.querySelector('[data-slot="canvas-model-main-tab"]')?.textContent).toBe(
      fixture.transform.name
    );
    expect(toolbar.querySelector('[data-slot="canvas-model-back"]')).toBeNull();
    expect(navigation.querySelector('[data-slot="canvas-model-main-tab"]')).not.toBeNull();
    expect(
      harness.container.querySelector('[data-slot="canvas-relational-tree-start-authoring"]')
    ).toBeNull();
    await act(async () =>
      fireEvent.mouseDown(
        navigation.querySelector<HTMLButtonElement>('[data-slot="canvas-workspace-tab"]')!,
        { button: 0, ctrlKey: false }
      )
    );
    expect(getCanvasShellState().canvasViewportProps?.externalNodeSurfaceActive).toBe(false);
  });

  it('routes the Properties header icon to the single semantic-editor tab without writing', async () => {
    const fixture = buildSemanticWorkbenchFixture();
    const onApplyNodeDraft = vi.fn(() => ({ outcome: 'no_changes' }) as const);
    await harness.render({
      layout: { inspectorPanelVisible: true },
      panels: {
        inspectorNode: fixture.transform,
        inspectorPreferredTabId: 'general',
        inspectorGraphNodes: [...fixture.sources, fixture.transform],
        inspectorGraphEdges: fixture.edges,
        relationalTreeAuthoring: {
          canEditNode: true,
          onApplyNodeDraft,
        },
      },
      graph: {
        nodesWithImpact: [
          {
            id: fixture.transform.id,
            position: { x: 200, y: 140 },
            type: 'dbtNode',
            data: { ...fixture.transform, pluginKind: fixture.transform.kind },
          },
        ],
      },
    });

    expect(harness.container.querySelector('[data-slot^="dvt-select-operation-"]')).toBeNull();
    const openEditor = harness.container.querySelector<HTMLButtonElement>(
      '[data-slot="canvas-node-workbench-header-actions"] [data-slot="canvas-open-semantic-editor"]'
    );
    expect(openEditor).not.toBeNull();
    const general = harness.container.querySelector(
      '[data-slot="canvas-node-workbench-general-content"]'
    );
    expect(general).not.toBeNull();
    expect(general?.querySelector('[data-slot="canvas-open-semantic-editor"]')).toBeNull();

    await act(async () => openEditor!.click());

    expect(harness.container.querySelector('[data-slot="canvas-model-editor"]')).not.toBeNull();
    expect(navigation.querySelector('[data-slot="canvas-model-main-tab"]')).not.toBeNull();
    expect(navigation.querySelectorAll('[data-slot="canvas-model-main-tab"]')).toHaveLength(1);
    expect(onApplyNodeDraft).not.toHaveBeenCalled();
    expect(
      harness.container.querySelector('[data-slot="canvas-node-workbench-overlay"]')
    ).toBeNull();
  });

  it('does not enter authoring when selecting an already participating source', async () => {
    const { data, fixture, onApplyNodeDraft } = await mountModel();
    await act(async () => data.onOpenNode?.(fixture.transform.id));
    const inputs = readModelInputs();
    await act(async () =>
      inputs
        .querySelector<HTMLButtonElement>('[data-slot="canvas-relational-tree-source"]')!
        .click()
    );
    expect(
      harness.container.querySelector('[data-slot="canvas-relational-tree-block-canvas"]')
    ).toBeNull();
    expect(onApplyNodeDraft).not.toHaveBeenCalled();
  });
});

function expectModelEditorDrawerIsolation(container: HTMLElement, editor: Element | null): void {
  const toolbar = requireModelShellElement(
    container.querySelector('[data-slot="canvas-model-toolbar"]'),
    'toolbar'
  );
  expect(toolbar.tagName).toBe('FOOTER');
  expect(editor?.firstElementChild).not.toBe(toolbar);
  expect(editor?.lastElementChild).toBe(toolbar);
  const sqlDisclosure = within(toolbar as HTMLElement).getByRole('button', {
    name: 'Open Model SQL',
  });
  const sqlPanel = requireModelShellElement(
    container.querySelector('[data-slot="canvas-model-sql"]'),
    'sqlPanel'
  );
  expect(sqlDisclosure.getAttribute('aria-expanded')).toBe('false');
  expect(sqlPanel).not.toBeNull();
  expect(sqlPanel.hasAttribute('hidden')).toBe(true);
  expect(sqlDisclosure.getAttribute('aria-controls')).toBe(sqlPanel.id);
}

function readWorkbenchPanelForTab(tab: HTMLElement): HTMLElement {
  const panel = document.getElementById(tab.getAttribute('aria-controls') ?? '');
  expect(panel).not.toBeNull();
  expect(panel?.getAttribute('role')).toBe('tabpanel');
  expect(panel?.getAttribute('aria-labelledby')).toBe(tab.id);
  return panel!;
}

function expectModelCloseControl(
  model: HTMLElement,
  modelPanel: HTMLElement,
  container: HTMLElement
): void {
  const modelClose = requireModelShellElement(
    navigation.querySelector('[data-slot="canvas-model-tab-close"]'),
    'modelClose'
  );
  expect(modelClose.tagName).toBe('BUTTON');
  expect(modelClose.closest('[role="tab"]')).toBeNull();
  expect(modelClose.getAttribute('tabindex')).toBe('0');
  expect(modelClose.closest('[role="tablist"]')).toBeNull();
  expect(model.getAttribute('aria-keyshortcuts')).toBe('Delete');
  expect(model.contains(modelClose)).toBe(false);
  expect(modelPanel.contains(container.querySelector('[data-slot="canvas-model-editor"]'))).toBe(
    true
  );
}

function expectInactiveWorkbenchPanels(
  panels: readonly (HTMLElement | undefined)[],
  activePanel: HTMLElement
): void {
  for (const inactive of panels) {
    if (inactive == null || inactive === activePanel) continue;
    expect(inactive.getAttribute('aria-hidden')).toBe('true');
    expect(inactive.hasAttribute('inert')).toBe(true);
  }
}

function requireModelShellElement<T extends Element>(
  element: T | null | undefined,
  label: string
): T {
  expect(element, `Expected ${label} presentation`).not.toBeNull();
  if (!element) throw new Error(`Expected ${label} presentation`);
  return element;
}
