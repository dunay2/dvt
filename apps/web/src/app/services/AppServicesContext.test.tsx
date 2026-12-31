// @vitest-environment jsdom

import { createAppServicesTestOverrides } from '../../testing/appServicesTestDoubles';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';

import type { IRunsPort } from '../ports/runs';
import type { CapabilitiesPort } from '../ports/capabilities';
import type { IPlansPort } from '../ports/plans';
import type {
  IWarehouseSourceImportPort,
  IWorkspaceAdminReadPort,
  IWorkspaceDiffQueryPort,
  IWorkspaceFileContentCommandPort,
  IWorkspaceFilesQueryPort,
  IWorkspaceGraphSnapshotQueryPort,
  IWorkspacePluginCatalogQueryPort,
} from '../ports/workspace';
import type { IWorkspaceGraphDraftAuthoringPort } from '../ports/workspaceGraphDraftAuthoring';
import type { IDbtProjectGraphQueryPort } from '../ports/dbtProjectGraph';
import type { IDbtProjectImportPort } from '../ports/dbtProjectImport';
import {
  AppServicesProvider,
  useCapabilitiesPort,
  useDbtProjectGraphQueryPort,
  useDbtProjectImportPort,
  usePlansService,
  useRunsService,
  useSessionContext,
  useShellFeedback,
  useWarehouseSourceImportPort,
  useWorkspaceAdminReadPort,
  useWorkspaceDiffQueryPort,
  useWorkspaceFileContentCommandPort,
  useWorkspaceFilesQueryPort,
  useWorkspaceGraphDraftAuthoringPort,
  useWorkspaceGraphSnapshotQueryPort,
  useWorkspacePluginCatalogQueryPort,
} from './AppServicesContext';

function clearStableContextKey(): void {
  Reflect.deleteProperty(
    globalThis as typeof globalThis & { __dvtAppServicesContext?: unknown },
    '__dvtAppServicesContext'
  );
  Reflect.deleteProperty(
    globalThis as typeof globalThis & { __dvtAppServicesContext__?: unknown },
    '__dvtAppServicesContext__'
  );
}

describe('AppServicesProvider', () => {
  let container: HTMLDivElement;
  let root: Root;
  let previousActEnvironment: boolean | undefined;

  const captured: {
    workspaceGraphSnapshotQuery: IWorkspaceGraphSnapshotQueryPort | null;
    workspaceFilesQuery: IWorkspaceFilesQueryPort | null;
    workspaceDiffQuery: IWorkspaceDiffQueryPort | null;
    workspacePluginCatalogQuery: IWorkspacePluginCatalogQueryPort | null;
    workspaceAdminRead: IWorkspaceAdminReadPort | null;
    warehouseSourceImport: IWarehouseSourceImportPort | null;
    workspaceFileContentCommand: IWorkspaceFileContentCommandPort | null;
    workspaceGraphDraftAuthoringPort: IWorkspaceGraphDraftAuthoringPort | null;
    dbtProjectGraphQueryPort: IDbtProjectGraphQueryPort | null;
    dbtProjectImportPort: IDbtProjectImportPort | null;
    runsService: IRunsPort | null;
    plansService: IPlansPort | null;
    capabilitiesPort: CapabilitiesPort | null;
    sessionContext: ReturnType<typeof useSessionContext> | null;
    shellFeedback: ReturnType<typeof useShellFeedback> | null;
  } = {
    workspaceGraphSnapshotQuery: null,
    workspaceFilesQuery: null,
    workspaceDiffQuery: null,
    workspacePluginCatalogQuery: null,
    workspaceAdminRead: null,
    warehouseSourceImport: null,
    workspaceFileContentCommand: null,
    workspaceGraphDraftAuthoringPort: null,
    dbtProjectGraphQueryPort: null,
    dbtProjectImportPort: null,
    runsService: null,
    plansService: null,
    capabilitiesPort: null,
    sessionContext: null,
    shellFeedback: null,
  };

  function Probe(): null {
    captured.workspaceGraphSnapshotQuery = useWorkspaceGraphSnapshotQueryPort();
    captured.workspaceFilesQuery = useWorkspaceFilesQueryPort();
    captured.workspaceDiffQuery = useWorkspaceDiffQueryPort();
    captured.workspacePluginCatalogQuery = useWorkspacePluginCatalogQueryPort();
    captured.workspaceAdminRead = useWorkspaceAdminReadPort();
    captured.warehouseSourceImport = useWarehouseSourceImportPort();
    captured.workspaceFileContentCommand = useWorkspaceFileContentCommandPort();
    captured.workspaceGraphDraftAuthoringPort = useWorkspaceGraphDraftAuthoringPort();
    captured.dbtProjectGraphQueryPort = useDbtProjectGraphQueryPort();
    captured.dbtProjectImportPort = useDbtProjectImportPort();
    captured.runsService = useRunsService();
    captured.plansService = usePlansService();
    captured.capabilitiesPort = useCapabilitiesPort();
    captured.sessionContext = useSessionContext();
    captured.shellFeedback = useShellFeedback();
    return null;
  }

  beforeEach(() => {
    const globalObject = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
    previousActEnvironment = globalObject.IS_REACT_ACT_ENVIRONMENT;
    globalObject.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    captured.workspaceGraphSnapshotQuery = null;
    captured.workspaceFilesQuery = null;
    captured.workspaceDiffQuery = null;
    captured.workspacePluginCatalogQuery = null;
    captured.workspaceAdminRead = null;
    captured.warehouseSourceImport = null;
    captured.workspaceFileContentCommand = null;
    captured.workspaceGraphDraftAuthoringPort = null;
    captured.dbtProjectGraphQueryPort = null;
    captured.dbtProjectImportPort = null;
    captured.runsService = null;
    captured.plansService = null;
    captured.capabilitiesPort = null;
    captured.sessionContext = null;
    captured.shellFeedback = null;

    const globalObject = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
    if (previousActEnvironment === undefined) {
      Reflect.deleteProperty(globalObject, 'IS_REACT_ACT_ENVIRONMENT');
    } else {
      globalObject.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
    }

    clearStableContextKey();
    vi.resetModules();
  });

  it('builds API services and exposes them through hooks', async () => {
    await act(async () => {
      root.render(
        <AppServicesProvider overrides={createAppServicesTestOverrides()}>
          <Probe />
        </AppServicesProvider>
      );
    });

    expect(captured.workspaceGraphSnapshotQuery).not.toBeNull();
    expect(captured.workspaceFilesQuery).not.toBeNull();
    expect(captured.workspaceDiffQuery).not.toBeNull();
    expect(captured.workspacePluginCatalogQuery).not.toBeNull();
    expect(captured.workspaceAdminRead).not.toBeNull();
    expect(captured.warehouseSourceImport).not.toBeNull();
    expect(captured.workspaceFileContentCommand).not.toBeNull();
    expect(captured.workspaceGraphDraftAuthoringPort).not.toBeNull();
    expect(captured.dbtProjectGraphQueryPort).not.toBeNull();
    expect(captured.dbtProjectImportPort).not.toBeNull();
    expect(captured.runsService).not.toBeNull();
    expect(captured.plansService).not.toBeNull();
    expect(captured.capabilitiesPort).not.toBeNull();
  });

  it('uses explicit overrides when provided', async () => {
    const shellFeedback = { success: vi.fn(), error: vi.fn() };
    const overrides = {
      ...createAppServicesTestOverrides(),
      dbtProjectImportPort: {
        installPackages: vi.fn(),
        validateProject: vi.fn(),
        importProject: vi.fn(),
      },
      capabilitiesPort: { loadCapabilities: vi.fn() },
      shellFeedback,
    };

    await act(async () => {
      root.render(
        <AppServicesProvider overrides={overrides}>
          <Probe />
        </AppServicesProvider>
      );
    });

    expect(captured.workspaceGraphSnapshotQuery).toBe(overrides.workspaceGraphSnapshotQuery);
    expect(captured.workspaceFilesQuery).toBe(overrides.workspaceFilesQuery);
    expect(captured.workspaceDiffQuery).toBe(overrides.workspaceDiffQuery);
    expect(captured.workspacePluginCatalogQuery).toBe(overrides.workspacePluginCatalogQuery);
    expect(captured.workspaceAdminRead).toBe(overrides.workspaceAdminRead);
    expect(captured.warehouseSourceImport).toBe(overrides.warehouseSourceImport);
    expect(captured.workspaceFileContentCommand).toBe(overrides.workspaceFileContentCommand);
    expect(captured.workspaceGraphDraftAuthoringPort).toBe(
      overrides.workspaceGraphDraftAuthoringPort
    );
    expect(captured.dbtProjectImportPort).toBe(overrides.dbtProjectImportPort);
    expect(captured.plansService).toBe(overrides.plansService);
    expect(captured.runsService).toBe(overrides.runsService);
    expect(captured.capabilitiesPort).toBe(overrides.capabilitiesPort);
    expect(captured.sessionContext).toBe(overrides.sessionContext);
    assert(captured.shellFeedback);
    captured.shellFeedback.success('Canvas selected');
    expect(shellFeedback.success).toHaveBeenCalledExactlyOnceWith('Canvas selected');
  });

  it('reuses the same context across module reevaluation in dev', async () => {
    clearStableContextKey();
    vi.resetModules();
    const firstLoad = await import('./AppServicesContext');
    vi.resetModules();
    const secondLoad = await import('./AppServicesContext');

    function CrossReloadProbe(): null {
      captured.plansService = secondLoad.usePlansService();
      return null;
    }

    await act(async () => {
      root.render(
        <firstLoad.AppServicesProvider overrides={createAppServicesTestOverrides()}>
          <CrossReloadProbe />
        </firstLoad.AppServicesProvider>
      );
    });

    expect(captured.plansService).not.toBeNull();
  });
});
