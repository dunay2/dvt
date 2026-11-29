// @vitest-environment jsdom

import { fireEvent } from '@testing-library/dom';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OperationalDrawerTabStrip } from './OperationalDrawerTabStrip';

const visibleTabs = [
  { id: 'data:clients' as const, label: 'Clients', count: null },
  { id: 'data:revenue' as const, label: 'Revenue', count: 1 },
];
const hiddenTabs = [{ id: 'data' as const, label: 'Datos', count: null }];

describe('OperationalDrawerTabStrip', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('exposes sibling close controls without changing selection', async () => {
    const onCloseTab = vi.fn();
    const onSelectTab = vi.fn();
    await act(async () => {
      root.render(
        <OperationalDrawerTabStrip
          activeTab="data:clients"
          ariaLabel="Operaciones del Canvas"
          closeTabLabel="Cerrar {tab}"
          hiddenTabs={hiddenTabs}
          onCloseTab={onCloseTab}
          onRestoreTab={vi.fn()}
          onSelectTab={onSelectTab}
          restoreTabsLabel="Mostrar ventanas"
          visibleTabs={visibleTabs}
        />
      );
    });

    const close = container.querySelector<HTMLElement>('[data-tab-close="data:clients"]');
    expect(close?.closest('[role="tab"]')).not.toBeNull();
    await act(async () => fireEvent.click(close!));
    expect(onCloseTab).toHaveBeenCalledWith('data:clients');
    expect(onSelectTab).not.toHaveBeenCalled();

    await act(async () =>
      fireEvent.keyDown(container.querySelector('[data-tab="data:revenue"]')!, { key: 'Delete' })
    );
    expect(onCloseTab).toHaveBeenCalledWith('data:revenue');
  });

  it('restores a hidden tab from the strip context menu', async () => {
    const onRestoreTab = vi.fn();
    await act(async () => {
      root.render(
        <OperationalDrawerTabStrip
          activeTab="data:clients"
          ariaLabel="Operaciones del Canvas"
          closeTabLabel="Cerrar {tab}"
          hiddenTabs={hiddenTabs}
          onCloseTab={vi.fn()}
          onRestoreTab={onRestoreTab}
          onSelectTab={vi.fn()}
          restoreTabsLabel="Mostrar ventanas"
          visibleTabs={visibleTabs}
        />
      );
    });

    await act(async () => fireEvent.contextMenu(container.querySelector('[role="tablist"]')!));
    const restore = document.body.querySelector<HTMLElement>('[data-restore-tab="data"]');
    expect(restore).not.toBeNull();
    await act(async () => fireEvent.click(restore!));
    expect(onRestoreTab).toHaveBeenCalledWith('data');
  });

  it('exposes a visible keyboard restore button after every tab has been hidden', async () => {
    // Removing the redundant heading must not strand users after closing the last tab.
    const onRestoreTab = vi.fn();
    await act(async () => {
      root.render(
        <OperationalDrawerTabStrip
          activeTab={null}
          ariaLabel="Operaciones del Canvas"
          closeTabLabel="Cerrar {tab}"
          hiddenTabs={hiddenTabs}
          onCloseTab={vi.fn()}
          onRestoreTab={onRestoreTab}
          onSelectTab={vi.fn()}
          restoreTabsLabel="Mostrar ventanas"
          visibleTabs={[]}
        />
      );
    });

    expect(container.querySelector('[role="tablist"]')).toBeNull();
    const restoreTarget = container.querySelector<HTMLElement>(
      'button[data-slot="bottom-operational-drawer-restore"]'
    );
    expect(restoreTarget?.tabIndex).toBe(0);
    expect(restoreTarget?.getAttribute('aria-label')).toBe('Mostrar ventanas');
    await act(async () => restoreTarget?.focus());
    expect(document.activeElement).toBe(restoreTarget);
    await act(async () => fireEvent.keyDown(restoreTarget!, { key: 'Enter' }));
    const restore = document.body.querySelector<HTMLElement>('[data-restore-tab="data"]');
    expect(restore).not.toBeNull();
    await act(async () => fireEvent.click(restore!));
    expect(onRestoreTab).toHaveBeenCalledWith('data');
  });
});
