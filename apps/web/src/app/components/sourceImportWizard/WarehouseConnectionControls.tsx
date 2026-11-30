/** Bind the shared connection editor to connection catalog queries and commands. */
import { ConnectionStep } from './ConnectionStep';
import { resolveSourceImportFailureMessage, useSourceImportLocalization } from './copy';
import { buildSourceImportFailure } from './types';
import type { WarehouseConnectionEditor } from './useWarehouseConnectionEditor';

export function WarehouseConnectionControls({
  controller,
  title,
}: Readonly<{ controller: WarehouseConnectionEditor; title?: string }>): JSX.Element {
  const { copy } = useSourceImportLocalization();
  const { state } = controller;
  const testState = controller.connectionTest.model;
  const connectionError = resolveSourceImportFailureMessage(
    copy,
    testState.status === 'failed'
      ? testState.failure
      : controller.connectionsQuery.isError
        ? buildSourceImportFailure('load-connections', controller.connectionsQuery.error)
        : state.loadError
  );
  const createConnectionError = resolveSourceImportFailureMessage(
    copy,
    state.createConnectionError
  );
  const renameConnectionError = resolveSourceImportFailureMessage(
    copy,
    state.renameConnectionError
  );
  return (
    <div id="source-import-section-connections">
      <ConnectionStep
        title={title}
        connections={state.connections}
        selectedConnection={controller.selectedConnectionObject}
        createConnectionFormOpen={state.createConnectionFormOpen}
        createConnectionForm={state.createConnectionForm}
        renameConnectionFormOpen={state.renameConnectionFormOpen}
        renameConnectionForm={state.renameConnectionForm}
        isLoadingConnections={state.isLoadingConnections}
        hasConnectionSnapshot={controller.connectionsQuery.data !== undefined}
        isCreatingConnection={state.isCreatingConnection}
        isRenamingConnection={state.isRenamingConnection}
        isTestingConnection={testState.status === 'loading'}
        connectionTestResult={testState.status === 'succeeded' ? testState.value : null}
        loadError={connectionError}
        createConnectionError={createConnectionError}
        createConnectionErrorCode={state.createConnectionError?.code ?? null}
        renameConnectionError={renameConnectionError}
        renameConnectionSucceeded={state.renameConnectionSucceeded}
        onSelectConnection={controller.setSelectedConnection}
        onOpenCreateConnectionForm={controller.openCreateConnectionForm}
        onCancelCreateConnectionForm={controller.cancelCreateConnectionForm}
        onCreateConnectionFormChange={controller.setCreateConnectionFormField}
        onOpenRenameConnectionForm={controller.openRenameConnectionForm}
        onCancelRenameConnectionForm={controller.cancelRenameConnectionForm}
        onRenameConnectionNameChange={controller.setRenameConnectionName}
        onCreateConnection={() => {
          void controller.handleCreateConnection();
        }}
        onTestConnection={() => {
          void controller.connectionTest.test();
        }}
        onRenameConnection={() => {
          void controller.handleRenameConnection();
        }}
      />
    </div>
  );
}
