// @vitest-environment jsdom

import { fireEvent, within } from '@testing-library/dom';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createShellTopBarHarness } from '../../components/shell/ShellTopBar.test-support';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasWorkspaceMenuContributionRegistrar } from './CanvasWorkspaceMenuContributionRegistrar';
import { CanvasWorkspaceTopBarIdentity } from './CanvasWorkspaceTopBarIdentity';

describe('CanvasWorkspaceTopBarIdentity Code commands', () => {
  const ui = createShellTopBarHarness();

  it.each([
    ['en', 'Code'],
    ['es', 'Código'],
  ] as const)(
    'projects the top Code command in the configured language (%s)',
    async (language, label) => {
      useApplicationLanguageStore.getState().configureApplicationLanguage(language);
      const selectCode = vi.fn();
      const showCanvas = vi.fn();
      await act(async () =>
        ui.root.render(
          <>
            <CanvasWorkspaceMenuContributionRegistrar
              activeCanvas={{ id: 'sales', kind: 'transformation', title: 'Sales' }}
              canExportProjectSnapshot={false}
              canImportProjectSnapshot={false}
              codeTab={{ active: false, onSelect: selectCode, onCanvas: showCanvas }}
            />
            <CanvasWorkspaceTopBarIdentity />
          </>
        )
      );
      const tabs = [...ui.container.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
      expect(tabs.map((tab) => tab.textContent)).toEqual(['Sales', label]);
      await act(async () => fireEvent.mouseDown(tabs[1]!, { button: 0, ctrlKey: false }));
      expect(selectCode).toHaveBeenCalledExactlyOnceWith();
      await act(async () => fireEvent.mouseDown(tabs[0]!, { button: 0, ctrlKey: false }));
      expect(showCanvas).toHaveBeenCalledExactlyOnceWith();
    }
  );
  it.each([
    ['en', 'Close: Code'],
    ['es', 'Cerrar: Código'],
  ] as const)('closes Code through the current command in %s', async (language, closeLabel) => {
    useApplicationLanguageStore.getState().configureApplicationLanguage(language);
    const selectCode = vi.fn();
    const showCanvas = vi.fn();
    const closeCode = vi.fn();
    const render = async (onClose?: () => void): Promise<void> =>
      act(async () =>
        ui.root.render(
          <>
            <CanvasWorkspaceMenuContributionRegistrar
              activeCanvas={{ id: 'sales', kind: 'transformation', title: 'Sales' }}
              canExportProjectSnapshot={false}
              canImportProjectSnapshot={false}
              codeTab={{ active: true, onSelect: selectCode, onCanvas: showCanvas, onClose }}
            />
            <CanvasWorkspaceTopBarIdentity />
          </>
        )
      );
    await render(closeCode);
    const close = within(ui.container).getByRole('button', { name: closeLabel });
    const code = ui.container.querySelector('[data-slot="canvas-code-main-tab"]')!;
    expect(close.closest('[role="tab"]')).toBeNull();
    expect(close.closest('[role="tablist"]')).toBeNull();
    expect(close.getAttribute('tabindex')).toBe('-1');
    expect(code.getAttribute('aria-keyshortcuts')).toBe('Delete');
    await act(async () => fireEvent.click(close));
    expect(closeCode).toHaveBeenCalledExactlyOnceWith();
    const replacement = vi.fn();
    await render(replacement);
    const globalDelete = vi.fn();
    document.addEventListener('keydown', globalDelete);
    try {
      await act(async () => fireEvent.keyDown(code, { key: 'Delete' }));
      expect(replacement).toHaveBeenCalledExactlyOnceWith();
      expect(globalDelete).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', globalDelete);
    }
    expect(selectCode).not.toHaveBeenCalled();
    expect(showCanvas).not.toHaveBeenCalled();
    await render();
    expect(within(ui.container).queryByRole('button', { name: closeLabel })).toBeNull();
    expect(code.getAttribute('aria-keyshortcuts')).toBeNull();
  });
});
