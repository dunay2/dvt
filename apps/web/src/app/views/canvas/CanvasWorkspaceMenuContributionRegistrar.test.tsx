// @vitest-environment jsdom

import { waitFor } from '@testing-library/dom';
import React, { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createShellTopBarHarness } from '../../components/shell/ShellTopBar.test-support';
import { useCanvasWorkspaceMenuContributionStore } from './canvasWorkspaceMenuContributionStore';
import type { CanvasWorkspaceMenuContribution } from './canvasWorkspaceMenuContributionStore';
import { CanvasWorkspaceMenuContributionRegistrar } from './CanvasWorkspaceMenuContributionRegistrar';

describe('CanvasWorkspaceMenuContributionRegistrar', () => {
  const ui = createShellTopBarHarness();

  it('does not let a stale Workspace menu cleanup clear an active replacement contribution', async () => {
    const staleContribution = {
      canExportProjectSnapshot: false,
      canImportProjectSnapshot: false,
      canOpenProjectCode: false,
      onExportProjectSnapshot: vi.fn(),
      onImportProjectSnapshotFile: vi.fn(),
      onOpenProjectCode: vi.fn(),
    };
    const activeContribution = {
      canExportProjectSnapshot: true,
      canImportProjectSnapshot: true,
      canOpenProjectCode: true,
      onExportProjectSnapshot: vi.fn(),
      onImportProjectSnapshotFile: vi.fn(),
      onOpenProjectCode: vi.fn(),
    };

    const { registerCanvasWorkspaceMenuContribution, clearCanvasWorkspaceMenuContribution } =
      useCanvasWorkspaceMenuContributionStore.getState();

    registerCanvasWorkspaceMenuContribution(staleContribution);
    registerCanvasWorkspaceMenuContribution(activeContribution);
    clearCanvasWorkspaceMenuContribution(staleContribution);

    await waitFor(() => {
      expect(useCanvasWorkspaceMenuContributionStore.getState().contribution).toBe(
        activeContribution
      );
    });

    clearCanvasWorkspaceMenuContribution(activeContribution);

    expect(useCanvasWorkspaceMenuContributionStore.getState().contribution).toBeNull();
  });

  it('keeps one registered snapshot while parent callback identities change', async () => {
    const onExportProjectSnapshot = vi.fn();
    const onImportProjectSnapshotFile = vi.fn();

    const renderRegistrar = (onOpenProjectCode: () => void): React.ReactElement => (
      <CanvasWorkspaceMenuContributionRegistrar
        canExportProjectSnapshot={false}
        canImportProjectSnapshot={false}
        onExportProjectSnapshot={onExportProjectSnapshot}
        onImportProjectSnapshotFile={onImportProjectSnapshotFile}
        onOpenProjectCode={onOpenProjectCode}
      />
    );

    const firstCommand = vi.fn();
    await act(async () => {
      ui.root.render(renderRegistrar(firstCommand));
    });
    const firstContribution = useCanvasWorkspaceMenuContributionStore.getState().contribution;

    const latestCommand = vi.fn();
    await act(async () => {
      ui.root.render(renderRegistrar(latestCommand));
    });

    const latestContribution = useCanvasWorkspaceMenuContributionStore.getState().contribution;
    expect(latestContribution).toBe(firstContribution);
    latestContribution?.onOpenProjectCode?.();
    expect(firstCommand).not.toHaveBeenCalled();
    expect(latestCommand).toHaveBeenCalledTimes(1);
  });

  it('keeps captured delegates current and retires unavailable commands', async () => {
    const commands = (): Record<
      'export' | 'import' | 'select' | 'close',
      ReturnType<typeof vi.fn<() => void>>
    > => ({
      export: vi.fn<() => void>(),
      import: vi.fn<() => void>(),
      select: vi.fn<() => void>(),
      close: vi.fn<() => void>(),
    });
    const first = commands();
    const latest = commands();
    const base = { canExportProjectSnapshot: true, canImportProjectSnapshot: true };
    const render = (value: CanvasWorkspaceMenuContribution): Promise<void> =>
      act(async () => ui.root.render(<CanvasWorkspaceMenuContributionRegistrar {...value} />));
    const contribution = (value: ReturnType<typeof commands>): CanvasWorkspaceMenuContribution => ({
      ...base,
      onExportProjectSnapshot: value.export,
      onImportProjectSnapshotFile: value.import,
      onSelectCanvas: value.select,
      codeTab: {
        active: true,
        onSelect: value.select,
        onCanvas: value.select,
        onClose: value.close,
      },
    });
    await render(contribution(first));
    const captured = useCanvasWorkspaceMenuContributionStore.getState().contribution!;
    await render(contribution(latest));
    expect(useCanvasWorkspaceMenuContributionStore.getState().contribution).toBe(captured);
    const file = new File(['{}'], 'snapshot.json', { type: 'application/json' });
    captured.onExportProjectSnapshot!();
    captured.onImportProjectSnapshotFile!(file);
    captured.onSelectCanvas!('sales');
    captured.codeTab!.onClose!();
    expect(latest.export).toHaveBeenCalledExactlyOnceWith();
    expect(latest.import).toHaveBeenCalledExactlyOnceWith(file);
    expect(latest.select).toHaveBeenCalledExactlyOnceWith('sales');
    expect(latest.close).toHaveBeenCalledExactlyOnceWith();
    for (const callback of Object.values(first)) expect(callback).not.toHaveBeenCalled();
    await render({
      ...base,
      codeTab: { active: true, onSelect: latest.select, onCanvas: latest.select },
    });
    const current = useCanvasWorkspaceMenuContributionStore.getState().contribution!;
    expect(current).not.toHaveProperty('onExportProjectSnapshot');
    expect(current).not.toHaveProperty('onImportProjectSnapshotFile');
    expect(current.onSelectCanvas).toBeUndefined();
    expect(current.codeTab).not.toHaveProperty('onClose');
    captured.onExportProjectSnapshot!();
    captured.onImportProjectSnapshotFile!(file);
    captured.onSelectCanvas!('sales');
    captured.codeTab!.onClose!();
    for (const callback of Object.values(latest)) expect(callback).toHaveBeenCalledTimes(1);
  });
});
