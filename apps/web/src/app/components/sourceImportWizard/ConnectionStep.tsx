import { Loader2, Search } from 'lucide-react';
import { useRef, useState, type Ref } from 'react';

import type {
  CreateWarehouseConnectionInput,
  RenameWarehouseConnectionInput,
  TestWarehouseConnectionResult,
  WarehouseConnection,
} from '../../ports/workspace';
import { ConnectionFeedback } from './ConnectionFeedback';
import { ConnectionOptions } from './ConnectionOptions';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { type SourceImportWizardCopy, useSourceImportLocalization } from './copy';
import type { SourceImportFailureCode } from './types';
import { WarehouseConnectionCreateForm } from './WarehouseConnectionCreateForm';
import { WarehouseConnectionRenameForm } from './WarehouseConnectionRenameForm';

interface ConnectionStepProps {
  title?: string;
  connections: readonly WarehouseConnection[];
  selectedConnection: string | null;
  createConnectionFormOpen: boolean;
  createConnectionForm: CreateWarehouseConnectionInput;
  renameConnectionFormOpen: boolean;
  renameConnectionForm: RenameWarehouseConnectionInput;
  isLoadingConnections: boolean;
  hasConnectionSnapshot: boolean;
  isCreatingConnection: boolean;
  isRenamingConnection: boolean;
  isTestingConnection: boolean;
  connectionTestResult: TestWarehouseConnectionResult | null;
  loadError: string | null;
  createConnectionError: string | null;
  createConnectionErrorCode: SourceImportFailureCode | null;
  renameConnectionError: string | null;
  renameConnectionSucceeded: boolean;
  onSelectConnection: (connectionId: string) => void;
  onOpenCreateConnectionForm: () => void;
  onCancelCreateConnectionForm: () => void;
  onCreateConnectionFormChange: <Field extends keyof CreateWarehouseConnectionInput>(
    field: Field,
    value: CreateWarehouseConnectionInput[Field]
  ) => void;
  onOpenRenameConnectionForm: () => void;
  onCancelRenameConnectionForm: () => void;
  onRenameConnectionNameChange: (name: string) => void;
  onCreateConnection: () => void;
  onTestConnection: () => void;
  onRenameConnection: () => void;
}

function formatConnectionCatalogSummary(
  connectionCount: number,
  copy: SourceImportWizardCopy['connection']
): string {
  const template = connectionCount === 1 ? copy.catalogSummarySingular : copy.catalogSummaryPlural;
  return template.replace('{count}', String(connectionCount));
}

type ActionProps = Readonly<{
  props: ConnectionStepProps;
  renameButtonRef: Ref<HTMLButtonElement>;
}>;

function ConnectionActions({ props, renameButtonRef }: ActionProps) {
  const { copy } = useSourceImportLocalization();
  const {
    selectedConnection,
    isCreatingConnection,
    isRenamingConnection,
    isTestingConnection,
    onOpenCreateConnectionForm,
    onOpenRenameConnectionForm,
    onTestConnection,
  } = props;
  const isConnectionActionBusy =
    isCreatingConnection || isRenamingConnection || isTestingConnection;
  const selectionDisabled = !selectedConnection || isConnectionActionBusy;
  return (
    <div
      data-slot="source-import-connection-actions"
      className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-3 md:w-auto md:shrink-0"
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full min-w-0"
        disabled={isConnectionActionBusy}
        onClick={onOpenCreateConnectionForm}
      >
        {copy.connection.createAction}
      </Button>
      <Button
        ref={renameButtonRef}
        type="button"
        variant="outline"
        size="sm"
        className="w-full min-w-0"
        disabled={selectionDisabled}
        onClick={onOpenRenameConnectionForm}
      >
        {copy.connection.renameAction}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full min-w-0"
        disabled={selectionDisabled}
        onClick={onTestConnection}
      >
        {isTestingConnection ? copy.connection.testingAction : copy.connection.testAction}
      </Button>
    </div>
  );
}

function ConnectionToolbar({
  props,
  renameButtonRef,
  searchValue,
  setSearchValue,
}: ActionProps & Readonly<{ searchValue: string; setSearchValue: (value: string) => void }>) {
  const { copy } = useSourceImportLocalization();
  const { hasConnectionSnapshot, connections } = props;
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-950/40 p-3">
      <div
        data-slot="source-import-connection-summary"
        className="mb-2 flex min-w-0 flex-col items-stretch gap-3 text-xs text-slate-300 md:flex-row md:items-start md:justify-between"
      >
        <div className="min-w-0">
          {hasConnectionSnapshot ? (
            <div>{formatConnectionCatalogSummary(connections.length, copy.connection)}</div>
          ) : null}
        </div>
        <ConnectionActions props={props} renameButtonRef={renameButtonRef} />
      </div>
      <label className="flex items-center gap-2 rounded-md border border-slate-700 bg-slate-950 px-3 py-2">
        <Search className="size-4 shrink-0 text-slate-400" />
        <input
          data-slot="source-import-connection-search"
          value={searchValue}
          aria-label={copy.connection.searchLabel}
          placeholder={copy.connection.searchLabel}
          className="min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-500"
          onInput={(event) => setSearchValue(event.currentTarget.value)}
          onChange={(event) => setSearchValue(event.currentTarget.value)}
        />
      </label>
    </div>
  );
}

function ConnectionForms({
  props,
  cancelRename,
}: Readonly<{ props: ConnectionStepProps; cancelRename: () => void }>) {
  const {
    connections,
    selectedConnection,
    createConnectionFormOpen,
    createConnectionForm,
    isCreatingConnection,
    createConnectionError,
    createConnectionErrorCode,
    onCreateConnectionFormChange,
    onCancelCreateConnectionForm,
    onCreateConnection,
    renameConnectionFormOpen,
    renameConnectionForm,
    isRenamingConnection,
    renameConnectionError,
    onRenameConnectionNameChange,
    onRenameConnection,
  } = props;
  const selectedConnectionObject = connections.find(
    (connection) => connection.id === selectedConnection
  );
  return (
    <>
      {createConnectionFormOpen ? (
        <WarehouseConnectionCreateForm
          form={createConnectionForm}
          isCreating={isCreatingConnection}
          error={createConnectionError}
          errorCode={createConnectionErrorCode}
          onFieldChange={onCreateConnectionFormChange}
          onCancel={onCancelCreateConnectionForm}
          onSubmit={onCreateConnection}
        />
      ) : null}

      {renameConnectionFormOpen && selectedConnectionObject ? (
        <WarehouseConnectionRenameForm
          currentName={selectedConnectionObject.name}
          form={renameConnectionForm}
          isRenaming={isRenamingConnection}
          error={renameConnectionError}
          onNameChange={onRenameConnectionNameChange}
          onCancel={cancelRename}
          onSubmit={onRenameConnection}
        />
      ) : null}
    </>
  );
}

export function ConnectionStep(props: ConnectionStepProps) {
  const { copy } = useSourceImportLocalization();
  const { title, connections, selectedConnection, hasConnectionSnapshot, onSelectConnection } =
    props;
  const [searchValue, setSearchValue] = useState('');
  const renameButtonRef = useRef<HTMLButtonElement>(null);
  const cancelRename = () => {
    props.onCancelRenameConnectionForm();
    queueMicrotask(() => renameButtonRef.current?.focus());
  };
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 flex items-center gap-2">
          <h3 className="text-lg font-medium">{title ?? copy.connection.title}</h3>
          {title == null ? <Badge variant="outline">{copy.connection.databaseBadge}</Badge> : null}
        </div>
        {title == null ? (
          <p className="mb-4 text-sm text-slate-300">{copy.connection.description}</p>
        ) : null}
      </div>

      <div className="space-y-2">
        {props.isLoadingConnections ? (
          <Card className="flex items-center gap-3 border-slate-600 p-4 text-slate-300">
            <Loader2 className="size-4 animate-spin" />
            {copy.connection.loading}
          </Card>
        ) : (
          <>
            <ConnectionToolbar
              props={props}
              renameButtonRef={renameButtonRef}
              searchValue={searchValue}
              setSearchValue={setSearchValue}
            />
            <ConnectionForms props={props} cancelRename={cancelRename} />
            <ConnectionOptions
              connections={connections}
              selectedConnection={selectedConnection}
              hasConnectionSnapshot={hasConnectionSnapshot}
              onSelectConnection={onSelectConnection}
              searchValue={searchValue}
            />
            <ConnectionFeedback
              loadError={props.loadError}
              connectionTestResult={props.connectionTestResult}
              renameConnectionSucceeded={props.renameConnectionSucceeded}
            />
          </>
        )}
      </div>
    </div>
  );
}
