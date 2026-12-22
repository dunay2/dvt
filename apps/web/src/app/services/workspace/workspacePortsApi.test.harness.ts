/** Owned concern: build API workspace port harnesses with named narrow ports. */
import { vi } from 'vitest';

import {
  createApiWarehouseSourceImportPort,
  createApiWarehouseSourceDataSampleQueryPort,
  createApiWorkspaceAdminReadPort,
  createApiWorkspaceDiffQueryPort,
  createApiWorkspaceGraphSnapshotQueryPort,
} from './workspacePorts.api';
import {
  createApiFlowViewRemovalCommandPort,
  createApiWorkspaceFileContentCommandPort,
  createApiWorkspaceFilesQueryPort,
} from './workspaceFiles.api';
import {
  createApiWorkspaceFileHistoryQueryPort,
  createApiWorkspaceFileVersionCommandPort,
} from './workspaceFileHistory.api';
import type { FrontendOperabilitySink } from '../../ports/frontendOperability';
import { createApiWorkspacePluginCatalogQueryPort } from './workspacePluginCatalog.api';
import { createApiClientHarness } from './workspaceApiClient.test.harness';

export function createApiWorkspacePortHarness(
  options: Parameters<typeof createApiClientHarness>[0] = {},
  frontendOperabilitySink: FrontendOperabilitySink = { record: vi.fn() }
) {
  const { apiClient, requestRaw, getJson, postJson } = createApiClientHarness(options);

  return {
    requestRaw,
    getJson,
    postJson,
    workspaceGraphSnapshotQuery: createApiWorkspaceGraphSnapshotQueryPort(apiClient),
    workspaceFilesQuery: createApiWorkspaceFilesQueryPort(apiClient),
    workspaceFileHistoryQuery: createApiWorkspaceFileHistoryQueryPort(apiClient),
    workspaceFileVersionCommand: createApiWorkspaceFileVersionCommandPort(apiClient),
    workspaceDiffQuery: createApiWorkspaceDiffQueryPort(apiClient),
    workspacePluginCatalogQuery: createApiWorkspacePluginCatalogQueryPort(apiClient),
    workspaceAdminRead: createApiWorkspaceAdminReadPort(),
    warehouseSourceImport: createApiWarehouseSourceImportPort(apiClient, frontendOperabilitySink),
    warehouseSourceDataSampleQuery: createApiWarehouseSourceDataSampleQueryPort(
      apiClient,
      frontendOperabilitySink
    ),
    flowViewRemovalCommand: createApiFlowViewRemovalCommandPort(apiClient),
    workspaceFileContentCommand: createApiWorkspaceFileContentCommandPort(apiClient),
  };
}
