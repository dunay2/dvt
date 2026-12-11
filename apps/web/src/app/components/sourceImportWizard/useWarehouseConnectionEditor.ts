/** Share the connection catalog and its edit controls between project settings and source import. */
import type {
  CreateWarehouseConnectionInput,
  IWarehouseSourceImportPort,
  WarehouseConnection,
} from '../../ports/workspace';
import { useWarehouseConnectionsQuery } from '../../queries/warehouseConnectionQueries';
import { useSourceImportLocalization } from './copy';
import { useSourceImportConnectionTest } from './useSourceImportConnectionTest';
import {
  emptySourceCatalogue,
  useSourceImportSession,
  type SourceImportSession,
  type SourceImportSessionOptions,
} from './useSourceImportSession';
import { warehouseConnectionCommands } from './warehouseConnectionCommands';

export type WarehouseConnectionEditorOptions = SourceImportSessionOptions &
  Readonly<{
    warehouseSourceImport: IWarehouseSourceImportPort;
    onConnectionRenamed?: (connection: WarehouseConnection) => void | Promise<void>;
    onConnectionCreated?: (connection: WarehouseConnection) => void | Promise<void>;
  }>;

function connectionForms(
  { patch, setState, initialWizardState }: SourceImportSession,
  selected: WarehouseConnection | undefined
) {
  function openRenameConnectionForm() {
    if (!selected) return;
    patch({
      createConnectionFormOpen: false,
      createConnectionError: null,
      renameConnectionFormOpen: true,
      renameConnectionForm: { name: selected.name },
      renameConnectionError: null,
      renameConnectionSucceeded: false,
      loadError: null,
    });
  }
  function setCreateConnectionFormField<Field extends keyof CreateWarehouseConnectionInput>(
    field: Field,
    value: CreateWarehouseConnectionInput[Field]
  ) {
    setState((previous) => ({
      ...previous,
      createConnectionForm: { ...previous.createConnectionForm, [field]: value },
      createConnectionError: null,
    }));
  }
  return {
    openCreateConnectionForm: () =>
      patch({
        createConnectionFormOpen: true,
        renameConnectionFormOpen: false,
        renameConnectionError: null,
        renameConnectionSucceeded: false,
        createConnectionError: null,
        loadError: null,
      }),
    cancelCreateConnectionForm: () =>
      patch({
        createConnectionFormOpen: false,
        createConnectionError: null,
        createConnectionForm: initialWizardState.createConnectionForm,
      }),
    setCreateConnectionFormField,
    openRenameConnectionForm,
    cancelRenameConnectionForm: () =>
      patch({
        renameConnectionFormOpen: false,
        renameConnectionError: null,
        renameConnectionSucceeded: false,
      }),
    setRenameConnectionName: (name: string) =>
      patch({ renameConnectionForm: { name }, renameConnectionError: null }),
  };
}

function selectConnection(session: SourceImportSession, selectedConnection: string | null) {
  session.setState((previous) => ({
    ...previous,
    ...(previous.selectedConnection === selectedConnection ? {} : emptySourceCatalogue()),
    currentStep:
      session.currentEntry.intent === 'manage-connections'
        ? 'connection'
        : selectedConnection == null
          ? previous.currentStep
          : 'selection',
    selectedConnection,
    createConnectionError: null,
    renameConnectionFormOpen: false,
    renameConnectionError: null,
    renameConnectionSucceeded: false,
    importResult: null,
  }));
}

export function useWarehouseConnectionEditor(options: WarehouseConnectionEditorOptions) {
  const { warehouseSourceImport, open } = options;
  const { copy } = useSourceImportLocalization();
  const connectionsQuery = useWarehouseConnectionsQuery(warehouseSourceImport, { enabled: open });
  const session = useSourceImportSession(options);
  const { state } = session;
  const connections = connectionsQuery.data ?? [];
  const selectedConnectionObject = connections.find((item) => item.id === state.selectedConnection);
  const connectionTest = useSourceImportConnectionTest(
    open,
    state.selectedConnection,
    session.owner,
    warehouseSourceImport
  );
  const controller = {
    state: {
      ...state,
      connections,
      isLoadingConnections: connectionsQuery.isPending && connectionsQuery.fetchStatus !== 'idle',
    },
    selectedConnectionObject,
    connectionsQuery,
    connectionTest,
    setSelectedConnection: (selected: string | null) => selectConnection(session, selected),
    ...connectionForms(session, selectedConnectionObject),
    ...warehouseConnectionCommands(session, warehouseSourceImport, copy, selectedConnectionObject, {
      onRenamed: options.onConnectionRenamed,
      onCreated: options.onConnectionCreated,
    }),
  };
  return { controller, session };
}

export type WarehouseConnectionEditor = ReturnType<
  typeof useWarehouseConnectionEditor
>['controller'];
