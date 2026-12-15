// @vitest-environment jsdom

import { fireEvent, within } from '@testing-library/dom';
import React, { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createShellTopBarHarness } from '../../components/shell/ShellTopBar.test-support';
import { CanvasWorkspaceModelTabs } from './CanvasWorkspaceModelTabs';

describe('CanvasWorkspaceModelTabs', () => {
  const ui = createShellTopBarHarness();

  it('keeps the Canvas tab mounted without selecting it during Model admission', async () => {
    const view = (modelEntryPending: boolean): JSX.Element => (
      <CanvasWorkspaceModelTabs canvasTitle="Sales" documentNavigation={{ modelEntryPending }} />
    );
    await act(async () => ui.root.render(view(true)));
    const canvas = within(ui.container).getByRole('tab', { name: 'Sales' });
    expect(canvas.getAttribute('aria-selected')).toBe('false');
    await act(async () => ui.root.render(view(false)));
    expect(canvas.getAttribute('aria-selected')).toBe('true');
  });

  type ChooseCanvas = (id: string, accepted?: () => void) => void;
  function switchingTabs(): {
    select: ReturnType<typeof vi.fn<ChooseCanvas>>;
    render: (id: string, saving?: boolean, scope?: string) => Promise<void>;
    open: (name: string) => Promise<void>;
  } {
    const select = vi.fn<ChooseCanvas>();
    const canvasDocuments = ['Orders', 'Sales', 'Products'].map((title) => ({
      title,
      kind: 'transformation' as const,
      id: title,
    }));
    const render = (activeId: string, saving = false, scope = 'dev'): Promise<void> =>
      act(async () =>
        ui.root.render(
          <CanvasWorkspaceModelTabs
            key={scope}
            canvasTitle={activeId}
            documentNavigation={{
              activeId,
              canvasDocuments,
              onSelectCanvas: saving ? undefined : select,
            }}
          />
        )
      );
    const open = (name: string): Promise<void> =>
      act(async () => {
        fireEvent.mouseDown(within(ui.container).getByRole('tab', { name }), { button: 0 });
      });
    return { select, render, open };
  }

  it('honours the last click including a return to the still active Canvas after its replacement saves', async () => {
    const { select, render, open } = switchingTabs();
    await render('Orders');
    await open('Sales');
    await render('Orders', true);
    await open('Products');
    await open('Orders');
    expect(select).toHaveBeenCalledTimes(1);
    await act(async () => select.mock.lastCall?.[1]?.());
    expect(select).toHaveBeenCalledTimes(1);
    await render('Sales');
    expect(select.mock.calls.map(([id]) => id)).toEqual(['Sales', 'Orders']);
    await render('Sales');
    expect(select).toHaveBeenCalledTimes(2);
  });

  it('discards deferred clicks on failure or a change of workspace', async () => {
    const { select, render, open } = switchingTabs();
    await render('Orders');
    await open('Sales');
    await render('Orders', true);
    await open('Products');
    await render('Orders');
    expect(select).toHaveBeenCalledTimes(1);
    await render('Orders', true);
    expect(
      within(ui.container).getByRole('tab', { name: 'Products' }).getAttribute('aria-disabled')
    ).toBe('true');
    await render('Orders');
    await open('Sales');
    await render('Orders', true);
    await open('Products');
    await render('Sales', false, 'other');
    await act(async () => select.mock.lastCall?.[1]?.());
    expect(select).toHaveBeenCalledTimes(2);
  });

  it('does not repeat a save when the final choice is already being opened', async () => {
    const { select, render, open } = switchingTabs();
    await render('Orders');
    await open('Sales');
    await render('Orders', true);
    await open('Products');
    await open('Sales');
    await act(async () => select.mock.lastCall?.[1]?.());
    await render('Sales');
    expect(select).toHaveBeenCalledTimes(1);
  });

  it('only offers the full name when a document label overflows', async () => {
    await act(async () => ui.root.render(<CanvasWorkspaceModelTabs canvasTitle="Sales" />));
    const tab = within(ui.container).getByRole('tab', { name: 'Sales' });
    const label = within(tab).getByText('Sales');
    Object.defineProperty(label, 'scrollWidth', { value: 70 });
    let width = 70;
    Object.defineProperty(label, 'clientWidth', { get: () => width });
    fireEvent.pointerOver(tab);
    expect(tab.hasAttribute('title')).toBe(false);
    width = 40;
    fireEvent.pointerOver(tab);
    expect(tab.title).toBe('Sales');
    width = 95;
    fireEvent.pointerOver(tab);
    expect(tab.hasAttribute('title')).toBe(false);
  });

  it('keeps Model close tabbable outside the tablist and delegates to its existing owner', async () => {
    const closeModel = vi.fn();
    const closeCode = vi.fn();
    const selectModel = vi.fn();
    await act(async () =>
      ui.root.render(
        <CanvasWorkspaceModelTabs
          canvasTitle="Sales"
          tab={{
            canvasId: 'sales',
            nodeId: 'model',
            label: 'Customers',
            active: true,
            onSelect: selectModel,
            onCanvas: vi.fn(),
            onClose: closeModel,
          }}
          codeTab={{ active: false, onSelect: vi.fn(), onCanvas: vi.fn(), onClose: closeCode }}
        />
      )
    );
    const close = ui.container.querySelector<HTMLButtonElement>(
      '[data-slot="canvas-model-tab-close"]'
    )!;
    expect(close.tabIndex).toBe(0);
    expect(close.closest('[role="tablist"]')).toBeNull();
    const tablist = within(ui.container).getByRole('tablist');
    expect(
      Array.from(tablist.querySelectorAll('button'), (button) => button.getAttribute('role'))
    ).toEqual(['tab', 'tab', 'tab']);
    await act(async () => fireEvent.click(close));
    expect(closeModel).toHaveBeenCalledExactlyOnceWith();
    expect(closeCode).not.toHaveBeenCalled();
    expect(selectModel).not.toHaveBeenCalled();
  });

  it.each(['canvas', 'model'] as const)(
    'activates the selected %s tab once when a pointer gesture also moves focus',
    async (kind) => {
      const select = vi.fn();
      await act(async () =>
        ui.root.render(
          <CanvasWorkspaceModelTabs
            canvasTitle="Sales"
            onShowCanvas={select}
            tab={{
              canvasId: 'sales',
              nodeId: 'model',
              label: 'Customers',
              active: kind === 'model',
              onSelect: select,
              onCanvas: select,
              onClose: vi.fn(),
            }}
          />
        )
      );
      const tab = ui.container.querySelector<HTMLButtonElement>(
        '[role="tab"][aria-selected="true"]'
      )!;
      await act(async () => {
        fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
        tab.focus();
      });
      expect(select).toHaveBeenCalledExactlyOnceWith();
      select.mockClear();
      await act(async () => fireEvent.mouseDown(tab, { button: 0, ctrlKey: false }));
      expect(select).toHaveBeenCalledExactlyOnceWith();
      select.mockClear();
      await act(async () => {
        fireEvent.mouseDown(tab, { button: 2 });
        fireEvent.mouseDown(tab, { button: 0, ctrlKey: true });
      });
      expect(select).not.toHaveBeenCalled();
    }
  );

  it('selects each inactive destination once and retains keyboard reentry without repeating Code', async () => {
    const select = vi.fn();
    function WorkspaceTabs(): JSX.Element {
      const [active, setActive] = React.useState('canvas');
      const activate = (key: string): void => {
        select(key);
        setActive(key);
      };
      return (
        <CanvasWorkspaceModelTabs
          canvasTitle="Sales"
          onShowCanvas={() => activate('canvas')}
          codeTab={{
            active: active === 'code',
            onSelect: () => activate('code'),
            onCanvas: vi.fn(),
          }}
          tab={{
            canvasId: 'sales',
            nodeId: 'model',
            label: 'Customers',
            active: active === 'model',
            onSelect: () => activate('model'),
            onCanvas: vi.fn(),
            onClose: vi.fn(),
          }}
        />
      );
    }
    await act(async () => ui.root.render(<WorkspaceTabs />));
    for (const label of ['Customers', 'Code', 'Sales']) {
      const tab = within(ui.container).getByRole('tab', { name: label });
      select.mockClear();
      await act(async () => fireEvent.mouseDown(tab, { button: 0, ctrlKey: false }));
      await act(async () => tab.focus());
      expect(select).toHaveBeenCalledTimes(1);
    }
    const model = within(ui.container).getByRole('tab', { name: 'Customers' });
    select.mockClear();
    await act(async () => model.focus());
    expect(select).toHaveBeenCalledExactlyOnceWith('model');
    select.mockClear();
    await act(async () => {
      model.blur();
      model.focus();
    });
    expect(select).toHaveBeenCalledExactlyOnceWith('model');
    const code = within(ui.container).getByRole('tab', { name: 'Code' });
    await act(async () => fireEvent.mouseDown(code, { button: 0, ctrlKey: false }));
    select.mockClear();
    await act(async () => fireEvent.mouseDown(code, { button: 0, ctrlKey: false }));
    expect(select).not.toHaveBeenCalled();
  });

  it('reveals the selected tab on entry and resize and releases its observer on exit', async () => {
    let selectedLeft = 160;
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element
    ) {
      const left = this.getAttribute('aria-selected') === 'true' ? selectedLeft : 0;
      return {
        left,
        right: left + 100,
        top: 0,
        bottom: 30,
        width: 100,
        height: 30,
        x: left,
        y: 0,
        toJSON: () => ({}),
      };
    });
    const disconnect = vi.fn();
    let resize: (() => void) | undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe = vi.fn();
        disconnect = disconnect;
      }
    );
    try {
      await act(async () => ui.root.render(<CanvasWorkspaceModelTabs canvasTitle="Sales" />));
      const strip = ui.container.querySelector<HTMLDivElement>('.canvas-workspace-model-tabs')!;
      expect(strip.scrollLeft).toBe(160);
      selectedLeft = -40;
      resize?.();
      expect(strip.scrollLeft).toBe(120);
      await act(async () => ui.root.render(null));
      expect(disconnect).toHaveBeenCalledOnce();
    } finally {
      rect.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
