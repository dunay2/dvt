// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { describe, expect, it, vi } from 'vitest';
import { CanvasNodeShell } from './CanvasNodeShell';
import { CanvasNodeMenuTrigger } from './CanvasNodeMenuTrigger';
import {
  CONTEXT_MENU_MODEL,
  setupCanvasNodeShellTestSurface,
} from './CanvasNodeShell.test-support';
const surface = setupCanvasNodeShellTestSurface();
import { flushSync } from 'react-dom';
/** Prove native menu commands and guarded focus restoration. */
describe('Canvas node contextual operations', () => {
  it('shares the menu with keyboard users without activating or marking the node', async () => {
    const select = vi.fn();
    const action = vi.fn();
    act(() =>
      surface.root.render(
        <CanvasNodeShell
          selected
          contextMenuModel={CONTEXT_MENU_MODEL}
          shouldShowSourceHandle={false}
          shouldShowTargetHandle={false}
          onContextMenuAction={action}
          onSelectNode={select}
        >
          Orders
          <CanvasNodeMenuTrigger label="Actions" />
        </CanvasNodeShell>
      )
    );
    const trigger = surface.container.querySelector<HTMLButtonElement>(
      '[data-slot="canvas-node-menu-trigger"]'
    )!;
    expect(trigger.closest('[data-selected="true"]')).not.toBeNull();
    await act(async () => {
      trigger.focus();
      fireEvent.click(trigger);
    });
    expect(select).not.toHaveBeenCalled();
    const item = document.querySelector<HTMLElement>(
      '[data-slot="canvas-node-context-menu-item"]'
    )!;
    expect(item.textContent).toBe('Duplicate');
    await act(async () => {
      fireEvent.click(item);
    });
    expect(action).toHaveBeenCalledExactlyOnceWith('duplicate-node');
  });

  it('opens node operations from a native right-click on the node body', async () => {
    const onContextMenuAction = vi.fn();

    act(() => {
      surface.root.render(
        <CanvasNodeShell
          contextMenuModel={CONTEXT_MENU_MODEL}
          shouldShowSourceHandle={false}
          shouldShowTargetHandle={false}
          onContextMenuAction={onContextMenuAction}
        >
          <div data-testid="node-body">Orders model</div>
        </CanvasNodeShell>
      );
    });

    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 });
    const target = surface.container.querySelector('[data-testid="node-body"]')!;
    await act(async () => {
      target.dispatchEvent(event);
    });

    expect(document.querySelector('[data-slot="canvas-node-context-menu"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="canvas-node-context-menu"]')?.textContent).toContain(
      'Duplicate'
    );
    expect(onContextMenuAction).not.toHaveBeenCalled();
  });

  it.each([
    { close: 'Escape', handoff: false, focused: true, replace: false },
    { close: 'Properties', handoff: false, focused: true, replace: false },
    { close: 'Properties', handoff: false, focused: true, replace: false, sourceTitle: true },
    { close: 'Properties', handoff: false, focused: true, replace: true, sourceTitle: true },
    { close: 'Properties', handoff: true, focused: true, replace: false },
    { close: 'Properties', handoff: false, focused: false, replace: false },
    { close: 'Properties', handoff: false, focused: true, replace: true },
    { close: 'Properties', handoff: true, focused: true, replace: true },
  ])(
    'restores focus after $close with handoff $handoff, focused opener $focused, replacement $replace and source title $sourceTitle',
    async ({ close, handoff, focused, replace, sourceTitle }) => {
      const onContextMenuAction = vi.fn();
      surface.container.classList.add('react-flow');
      const renderCard = (key: string): void => {
        act(() => {
          surface.root.render(
            <div className="react-flow__node" data-id={CONTEXT_MENU_MODEL.target.nodeId}>
              <CanvasNodeShell
                key={key}
                contextMenuModel={{
                  ...CONTEXT_MENU_MODEL,
                  actionGroups: [
                    {
                      id: 'inspect',
                      label: 'Inspect',
                      actions: [
                        {
                          id: 'open-properties',
                          label: 'Properties',
                          intent: 'query',
                          disabled: false,
                        },
                      ],
                    },
                  ],
                }}
                shouldShowSourceHandle={false}
                shouldShowTargetHandle={false}
                onContextMenuAction={onContextMenuAction}
                onOpenNode={vi.fn()}
              >
                {sourceTitle ? (
                  <span tabIndex={0} data-slot="graph-node-source-identity-trigger">
                    Source identity
                  </span>
                ) : (
                  'Orders model'
                )}
              </CanvasNodeShell>
              <input aria-label="Inspector name" />
            </div>
          );
        });
      };
      renderCard('before');

      const shell = surface.container.querySelector<HTMLElement>(
        '[data-slot="canvas-node-shell"]'
      )!;
      const inspectorInput = surface.container.querySelector('input')!;
      const opener = shell.querySelector<HTMLElement>('span') ?? shell;
      await act(async () => {
        if (focused) shell.focus();
        fireEvent.contextMenu(opener);
      });
      const menu = document.querySelector<HTMLElement>('[data-slot="canvas-node-context-menu"]')!;
      expect(menu).not.toBeNull();
      const closed = new Promise<void>((resolveClosed) => {
        menu.addEventListener(
          'focusScope.autoFocusOnUnmount',
          () => queueMicrotask(resolveClosed),
          { once: true }
        );
      });

      await act(async () => {
        flushSync(() => {
          if (close === 'Escape') fireEvent.keyDown(menu, { key: 'Escape' });
          else fireEvent.click(menu.querySelector('[role="menuitem"]')!);
        });
        if (replace) renderCard('after');
        if (handoff) {
          inspectorInput.focus();
          expect(document.activeElement).toBe(inspectorInput);
        }
        await closed;
      });

      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
      const activeCard = surface.container.querySelector('[data-slot="canvas-node-shell"]');
      const expected = activeCard?.querySelector('span') ?? activeCard;
      expect(document.activeElement).toBe(handoff ? inspectorInput : expected);
      expect(document.querySelector('[data-slot="canvas-node-context-menu"]')).toBeNull();
      if (close === 'Escape') expect(onContextMenuAction).not.toHaveBeenCalled();
      else {
        expect(onContextMenuAction).toHaveBeenCalledOnce();
        expect(onContextMenuAction).toHaveBeenCalledWith('open-properties');
      }
    }
  );
});
