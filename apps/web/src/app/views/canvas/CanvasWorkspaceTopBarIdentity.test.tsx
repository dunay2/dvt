// @vitest-environment jsdom

import { fireEvent, within } from '@testing-library/dom';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createShellTopBarHarness } from '../../components/shell/ShellTopBar.test-support';
import { useCanvasWorkspaceMenuContributionStore } from './canvasWorkspaceMenuContributionStore';
import { CanvasWorkspaceMenuContributionRegistrar } from './CanvasWorkspaceMenuContributionRegistrar';
import { CanvasWorkspaceTopBarIdentity } from './CanvasWorkspaceTopBarIdentity';

describe('CanvasWorkspaceTopBarIdentity', () => {
  const ui = createShellTopBarHarness();

  it('renders the active Canvas identity as minimal shell top-bar context', async () => {
    await act(async () => {
      ui.root.render(
        <>
          <CanvasWorkspaceMenuContributionRegistrar
            activeCanvas={{
              id: 'warehouse-canvas',
              kind: 'transformation',
              title: 'Warehouse project',
            }}
            canExportProjectSnapshot
            canImportProjectSnapshot
            onExportProjectSnapshot={vi.fn()}
            onImportProjectSnapshotFile={vi.fn()}
          />
          <CanvasWorkspaceTopBarIdentity />
        </>
      );
    });

    const activeCanvasIdentity = ui.container.querySelector(
      '[data-slot="shell-active-canvas-identity"]'
    );

    expect(activeCanvasIdentity).not.toBeNull();
    expect(activeCanvasIdentity?.querySelector('[role="tab"]')?.textContent).toBe(
      'Warehouse project'
    );
    expect(activeCanvasIdentity?.getAttribute('data-canvas-id')).toBe('warehouse-canvas');
    expect(activeCanvasIdentity?.getAttribute('data-kind')).toBe('transformation');
    expect(ui.container.textContent).not.toContain('Export');
    expect(ui.container.textContent).not.toContain('Import');
  });

  it('shows saved documents on entry, closes only after accepted navigation and resets on scope change', async () => {
    const select = vi.fn<(id: string, onSelected?: () => void) => void>();
    const documents = ['Orders', 'Customers', 'Sales'].map((title) => ({
      id: title.toLowerCase(),
      kind: 'transformation',
      title,
    }));
    const render = (index: number, scope = 'first', saving = false): Promise<void> =>
      act(async () =>
        ui.root.render(
          <>
            <CanvasWorkspaceMenuContributionRegistrar
              activeCanvas={documents[index]}
              documentScope={scope}
              canvasDocuments={documents}
              onSelectCanvas={saving ? undefined : select}
              canExportProjectSnapshot={false}
              canImportProjectSnapshot={false}
            />
            <CanvasWorkspaceTopBarIdentity />
          </>
        )
      );
    const tabs = (): (string | null)[] =>
      within(ui.container)
        .getAllByRole('tab')
        .map((tab) => tab.textContent);
    await render(0);
    expect(tabs()).toEqual(['Orders', 'Customers', 'Sales']);
    await render(1);
    await render(0);
    expect(tabs()).toEqual(['Orders', 'Customers', 'Sales']);
    const closeButtons = (): HTMLButtonElement[] =>
      Array.from(
        ui.container.querySelectorAll<HTMLButtonElement>('[data-slot="canvas-canvas-tab-close"]')
      );
    const controls = closeButtons();
    expect(controls).toHaveLength(3);
    await render(0, 'first', true);
    expect(closeButtons()).toEqual(controls);
    expect(controls.every((button) => button.disabled)).toBe(true);
    await act(async () =>
      fireEvent.keyDown(within(ui.container).getByRole('tab', { name: 'Customers' }), {
        key: 'Delete',
      })
    );
    expect(select).not.toHaveBeenCalled();
    expect(tabs()).toEqual(['Orders', 'Customers', 'Sales']);
    await render(0);
    expect(controls.every((button) => button.isConnected && !button.disabled)).toBe(true);
    await act(async () =>
      fireEvent.keyDown(within(ui.container).getByRole('tab', { name: 'Orders' }), {
        key: 'Delete',
      })
    );
    expect(select.mock.lastCall?.[0]).toBe('customers');
    expect(tabs()).toEqual(['Orders', 'Customers', 'Sales']);
    await act(async () => select.mock.lastCall?.[1]?.());
    await render(1);
    expect(tabs()).toEqual(['Customers', 'Sales']);
    await render(0);
    expect(tabs()).toEqual(['Orders', 'Customers', 'Sales']);
    await render(0, 'second');
    expect(tabs()).toEqual(['Orders', 'Customers', 'Sales']);
  });

  it('observes the workspace tab strip once when it is mounted inside the shell identity', async () => {
    useCanvasWorkspaceMenuContributionStore.getState().registerCanvasWorkspaceMenuContribution({
      activeCanvas: { id: 'sales', kind: 'transformation', title: 'Sales' },
      canExportProjectSnapshot: false,
      canImportProjectSnapshot: false,
    });
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = observe;
        disconnect = disconnect;
      }
    );
    try {
      await act(async () => ui.root.render(<CanvasWorkspaceTopBarIdentity />));
      expect(observe).toHaveBeenCalledExactlyOnceWith(
        ui.container.querySelector('.canvas-workspace-model-tabs')
      );
      await act(async () => ui.root.render(null));
      expect(disconnect).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('excludes foreign Canvas tabs and commands from the active top-bar context', async () => {
    const previous = useCanvasWorkspaceMenuContributionStore.getState();
    const foreignCommand = vi.fn();
    useCanvasWorkspaceMenuContributionStore.setState({
      contribution: {
        activeCanvas: { id: 'sales', kind: 'transformation', title: 'Sales' },
        canExportProjectSnapshot: false,
        canImportProjectSnapshot: false,
      },
      modelTab: {
        canvasId: 'foreign',
        nodeId: 'model',
        label: 'Foreign Model',
        active: true,
        onSelect: foreignCommand,
        onCanvas: foreignCommand,
        onClose: foreignCommand,
      },
      modelTabList: {
        canvasId: 'foreign',
        tabs: [
          {
            nodeId: 'other',
            label: 'Foreign saved Model',
            onSelect: foreignCommand,
            onClose: foreignCommand,
          },
        ],
      },
      modelBrowser: {
        canvasId: 'foreign',
        mode: 'semantic',
        onBrowse: foreignCommand,
        onCanvas: foreignCommand,
      },
    });
    try {
      await act(async () => ui.root.render(<CanvasWorkspaceTopBarIdentity />));
      const tabs = within(ui.container).getAllByRole('tab');
      expect(tabs.map((tab) => tab.textContent)).toEqual(['Sales']);
      await act(async () => fireEvent.mouseDown(tabs[0]!, { button: 0, ctrlKey: false }));
      expect(foreignCommand).not.toHaveBeenCalled();
      expect(
        ui.container
          .querySelector('[data-slot="shell-active-canvas-identity"]')
          ?.getAttribute('data-canvas-id')
      ).toBe('sales');
    } finally {
      useCanvasWorkspaceMenuContributionStore.setState({
        modelTab: previous.modelTab,
        modelTabList: previous.modelTabList,
        modelBrowser: previous.modelBrowser,
      });
    }
  });
});
