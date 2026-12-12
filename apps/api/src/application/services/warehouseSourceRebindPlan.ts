/**
 * Owned concern: verify and plan one physical warehouse Source rebind without
 * performing graph or file writes.
 */
import {
  ConnectedSourceRefSchema,
  isRelationalSourceObject,
  type ConnectedSourceRef,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';

import {
  SourceObjectNotFoundError,
  UnsupportedSourceObjectImportError,
} from '../ports/warehouseSourceImport.js';
import {
  WarehouseSourceRebindUnverifiedError,
  type RebindWarehouseSourceInput,
} from '../ports/warehouseSourceRebind.js';
import type { IWorkspaceFileRepository } from '../ports/workspaceFiles.js';

import type { WarehouseConnectionSourceObjectReader } from './WarehouseConnectionSourceObjectReader.js';
import {
  assertBindingAvailable,
  locateLogicalSource,
  readConnectedSourceRef,
} from './warehouseLogicalSource.js';
import type { SourceYamlRebindPlan } from './warehouseSourceRebindArtifactTransaction.js';
import { assertCompatibleColumns, readPersistedColumns } from './warehouseSourceRebindColumns.js';
import { rebindDraft } from './warehouseSourceRebindLineage.js';
import { buildSourceYamlRebindPlan } from './warehouseSourceRebindYaml.js';

export type PreparedWarehouseSourceRebind = Readonly<{
  nextDraft: WorkspaceGraphAuthoringDraft;
  nextRef: ConnectedSourceRef;
  yamlPlan: SourceYamlRebindPlan;
}>;

export async function prepareWarehouseSourceRebind(input: {
  command: RebindWarehouseSourceInput;
  draft: WorkspaceGraphAuthoringDraft;
  sourceObjectReader: WarehouseConnectionSourceObjectReader;
  workspaceFiles: Pick<IWorkspaceFileRepository, 'getFileContent'>;
}): Promise<PreparedWarehouseSourceRebind> {
  const located = locateLogicalSource(input.draft, input.command.nodeId);
  const currentRef = readConnectedSourceRef(located.node);
  const persistedColumns = readPersistedColumns(located.node);
  const targetCatalog = await input.sourceObjectReader.read(
    input.command.scope,
    input.command.connectionId
  );
  const targetObject = targetCatalog.sourceObjects.find(
    (candidate) => candidate.objectId === input.command.sourceObjectId
  );
  if (targetObject == null) throw new SourceObjectNotFoundError(input.command.sourceObjectId);
  if (!isRelationalSourceObject(targetObject)) {
    throw new UnsupportedSourceObjectImportError(targetObject.objectId, targetObject.locator.kind);
  }
  const databaseUser = targetCatalog.databaseUser?.trim();
  if (!databaseUser) {
    throw new WarehouseSourceRebindUnverifiedError(
      'The target connection did not expose the governed database user required for dbt binding.'
    );
  }
  assertCompatibleColumns(persistedColumns, targetObject.columns);

  const nextRef = ConnectedSourceRefSchema.parse({
    schemaVersion: 'connected-source-ref.v1',
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: targetCatalog.connection.id,
      provider: targetCatalog.connection.type,
    },
    sourceObjectId: targetObject.objectId,
  });
  assertBindingAvailable(located.canvas, located.node.id, nextRef);

  return {
    nextRef,
    yamlPlan: await buildSourceYamlRebindPlan({
      workspaceFiles: input.workspaceFiles,
      scope: input.command.scope,
      node: located.node,
      targetRef: nextRef,
      targetObject,
      databaseUser,
    }),
    nextDraft: rebindDraft({
      draft: input.draft,
      located,
      currentRef,
      nextRef,
      targetObject,
      connectionName: targetCatalog.connection.name,
      databaseUser,
    }),
  };
}
