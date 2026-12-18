// @vitest-environment jsdom

import { fireEvent, waitFor, within } from '@testing-library/dom';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createShellTopBarHarness } from '../../components/shell/ShellTopBar.test-support';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasWorkspaceMenuControls } from './CanvasWorkspaceMenuControls';
import { CanvasWorkspaceMenuContributionRegistrar } from './CanvasWorkspaceMenuContributionRegistrar';
import { CanvasWorkspaceTopBarIdentity } from './CanvasWorkspaceTopBarIdentity';

describe('CanvasWorkspaceMenuControls', () => {
  const ui = createShellTopBarHarness();

  it('renders contributed project snapshot commands in the Workspace menu', async () => {
    const onExportProjectSnapshot = vi.fn();
    const onImportProjectSnapshotFile = vi.fn();
    const snapshotFile = new File(['{}'], 'project-snapshot.json', {
      type: 'application/json',
    });

    await act(async () => {
      ui.root.render(
        <DropdownMenu open>
          <DropdownMenuTrigger>Workspace</DropdownMenuTrigger>
          <DropdownMenuContent forceMount>
            <CanvasWorkspaceMenuContributionRegistrar
              canExportProjectSnapshot
              canImportProjectSnapshot
              canOpenProjectCode
              onExportProjectSnapshot={onExportProjectSnapshot}
              onImportProjectSnapshotFile={onImportProjectSnapshotFile}
            />
            <CanvasWorkspaceMenuControls />
          </DropdownMenuContent>
        </DropdownMenu>
      );
    });

    await act(async () => {
      document.body
        .querySelector<HTMLDivElement>('[data-slot="canvas-workspace-export-command"]')
        ?.click();
    });

    expect(onExportProjectSnapshot).toHaveBeenCalledTimes(1);

    expect(
      document.querySelector('[data-slot="canvas-workspace-open-project-code-command"]')
    ).toBeNull();
    expect(
      document.querySelector('[data-slot="canvas-workspace-explore-project-command"]')
    ).toBeNull();

    await act(async () => {
      fireEvent.change(
        document.body.querySelector<HTMLInputElement>(
          '[data-slot="canvas-workspace-import-input"]'
        )!,
        {
          target: { files: [snapshotFile] },
        }
      );
    });

    expect(onImportProjectSnapshotFile).toHaveBeenCalledWith(snapshotFile);
  });

  // Retiring the explorer dialog must preserve the existing canvas selection command.
  it('offers multiple canvases in Project and delegates selection without snapshot side effects', async () => {
    const select = vi.fn();
    const exportSnapshot = vi.fn();
    const documents = [
      { id: 'sales', title: 'Sales', kind: 'transformation' },
      { id: 'orders', title: 'Orders', kind: 'transformation' },
      { id: 'canvas', title: 'Canvas', kind: 'transformation' },
      { id: 'custom', title: 'Canvas', kind: 'transformation' },
    ];
    await act(async () =>
      ui.root.render(
        <DropdownMenu open>
          <DropdownMenuTrigger>Project</DropdownMenuTrigger>
          <DropdownMenuContent>
            <CanvasWorkspaceMenuContributionRegistrar
              activeCanvas={documents[0]}
              canvasDocuments={documents}
              onSelectCanvas={select}
              canExportProjectSnapshot
              canImportProjectSnapshot={false}
              onExportProjectSnapshot={exportSnapshot}
            />
            <CanvasWorkspaceMenuControls />
          </DropdownMenuContent>
        </DropdownMenu>
      )
    );
    const trigger = within(document.body).getByRole('menuitem', { name: 'Flows' });
    await act(async () => {
      trigger.focus();
      fireEvent.keyDown(trigger, { key: 'ArrowRight' });
    });
    const orders = await waitFor(() =>
      within(document.body).getByRole('menuitemradio', { name: 'Orders' })
    );
    expect(within(document.body).getByRole('menuitemradio', { name: 'Flow' })).toBeTruthy();
    expect(within(document.body).getByRole('menuitemradio', { name: 'Canvas' })).toBeTruthy();
    expect(
      within(document.body)
        .getByRole('menuitemradio', { name: 'Sales' })
        .getAttribute('aria-checked')
    ).toBe('true');
    await act(async () => fireEvent.click(orders));
    expect(select).toHaveBeenCalledExactlyOnceWith('orders');
    expect(exportSnapshot).not.toHaveBeenCalled();
  });

  it('renders project commands and active Canvas context in the configured language', async () => {
    useApplicationLanguageStore.getState().configureApplicationLanguage('es');

    await act(async () => {
      ui.root.render(
        <DropdownMenu open>
          <DropdownMenuTrigger>Espacio de trabajo</DropdownMenuTrigger>
          <DropdownMenuContent forceMount>
            <CanvasWorkspaceMenuContributionRegistrar
              activeCanvas={{ id: 'transformaciones', kind: 'transformation', title: 'Ventas' }}
              canExportProjectSnapshot
              canImportProjectSnapshot
              canOpenProjectCode
              onExportProjectSnapshot={vi.fn()}
              onImportProjectSnapshotFile={vi.fn()}
              onOpenProjectCode={vi.fn()}
            />
            <CanvasWorkspaceMenuControls />
            <CanvasWorkspaceTopBarIdentity />
          </DropdownMenuContent>
        </DropdownMenu>
      );
    });

    expect(document.body.textContent).not.toContain('Importar proyecto dbt');
    expect(document.body.textContent).not.toContain('Acciones del proyecto');
    expect(document.body.textContent).toContain('Instantáneas del proyecto');
    expect(document.body.textContent).not.toContain('Explorar proyecto');
    expect(document.body.textContent).not.toContain('Abrir código del proyecto');
    expect(document.body.textContent).not.toContain('Open project code');
    expect(
      document.body
        .querySelector('[data-slot="shell-active-canvas-identity"]')
        ?.getAttribute('aria-label')
    ).toBe('Flow activo: Ventas');
    expect(
      document.body.querySelector('[data-slot="shell-active-canvas-identity"] [role="tab"]')
        ?.textContent
    ).toBe('Ventas');
  });
});
