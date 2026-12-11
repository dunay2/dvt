/** Validate catalog edits and reconcile each warehouse command receipt with its issuing scope. */
import { PostgresCredentialRefSchema } from '@dvt/contracts';
import { toast } from 'sonner';
import type {
  CreateWarehouseConnectionInput,
  IWarehouseSourceImportPort,
  WarehouseConnection,
} from '../../ports/workspace';
import {
  extractHttpErrorReason,
  extractHttpErrorTarget,
} from '../../services/api/classifyHttpError';
import { resolveSourceImportFailureMessage, type SourceImportWizardCopy } from './copy';
import {
  buildSourceImportFailure,
  type SourceImportFailure,
  type SourceImportFailureCode,
} from './types';
import { emptySourceCatalogue, type SourceImportSession } from './useSourceImportSession';

type Command = Readonly<{
  issue: () => Promise<WarehouseConnection>;
  commit: (connection: WarehouseConnection) => void;
  fail: (failure: SourceImportFailure) => void;
  kind: 'create-connection' | 'rename-connection';
  accepted?: (connection: WarehouseConnection) => void | Promise<void>;
  success: string;
}>;

function failureCode(kind: Command['kind'], error: unknown): SourceImportFailureCode {
  const reason = extractHttpErrorReason(error);
  if (reason === 'warehouse_connection_duplicate') return 'connection-name-conflict';
  if (
    reason === 'invalid_credential_reference' &&
    extractHttpErrorTarget(error) === 'credentialRef'
  )
    return 'create-connection-credential-reference';
  return kind;
}

function validateCreate(input: CreateWarehouseConnectionInput): SourceImportFailure | null {
  if ([input.name, input.database, input.credentialRef].includes(''))
    return buildSourceImportFailure('create-connection-validation');
  return PostgresCredentialRefSchema.safeParse(input.credentialRef).success
    ? null
    : buildSourceImportFailure('create-connection-credential-reference');
}

async function runCommand(
  session: SourceImportSession,
  copy: SourceImportWizardCopy,
  command: Command
) {
  const { connectionCache, currentScope, isCurrentRequest } = session;
  try {
    const connection = await command.issue();
    await connectionCache.acceptReceipt(currentScope, connection);
    if (command.kind === 'rename-connection') await connectionCache.refreshRenamedProjections();
    if (!isCurrentRequest()) return;
    await command.accepted?.(connection);
    if (!isCurrentRequest()) return;
    command.commit(connection);
    toast.success(command.success);
  } catch (error) {
    if (!isCurrentRequest()) return;
    const failure = buildSourceImportFailure(failureCode(command.kind, error), error);
    command.fail(failure);
    toast.error(resolveSourceImportFailureMessage(copy, failure));
  }
}

export function warehouseConnectionCommands(
  session: SourceImportSession,
  port: IWarehouseSourceImportPort,
  copy: SourceImportWizardCopy,
  selected: WarehouseConnection | undefined,
  {
    onRenamed,
    onCreated,
  }: Readonly<{
    onRenamed?: Command['accepted'];
    onCreated?: Command['accepted'];
  }>
) {
  const { patch, state, currentEntry } = session;
  async function handleCreateConnection() {
    if (!session.isCurrentRequest()) return;
    const form = state.createConnectionForm;
    const input = {
      ...form,
      name: form.name.trim(),
      database: form.database.trim(),
      credentialRef: form.credentialRef.trim(),
    };
    const failure = validateCreate(input);
    if (failure) return patch({ createConnectionError: failure });
    patch({ isCreatingConnection: true, createConnectionError: null, loadError: null });
    await runCommand(session, copy, {
      kind: 'create-connection',
      accepted: onCreated,
      issue: () => port.createWarehouseConnection(input),
      commit: (connection) =>
        patch({
          ...emptySourceCatalogue(),
          ...(currentEntry.intent === 'import-sources' &&
          currentEntry.initialSelection?.kind === 'dbt-source-binding'
            ? { currentStep: 'selection' as const }
            : {}),
          selectedConnection: connection.id,
          createConnectionFormOpen: false,
          createConnectionForm: session.initialWizardState.createConnectionForm,
          importResult: null,
        }),
      fail: (createConnectionError) => patch({ createConnectionError }),
      success: copy.connection.createSuccess,
    });
    patch({ isCreatingConnection: false });
  }

  async function handleRenameConnection() {
    if (!selected || !session.isCurrentRequest()) return;
    const name = state.renameConnectionForm.name.trim();
    if (!name || name === selected.name.trim())
      return patch({
        renameConnectionError: buildSourceImportFailure('rename-connection-validation'),
      });
    patch({ isRenamingConnection: true, renameConnectionError: null, loadError: null });
    await runCommand(session, copy, {
      kind: 'rename-connection',
      issue: () => port.renameWarehouseConnection(selected.id, { name }),
      accepted: onRenamed,
      commit: () =>
        patch({
          renameConnectionFormOpen: false,
          renameConnectionForm: { name: '' },
          renameConnectionError: null,
          renameConnectionSucceeded: true,
        }),
      fail: (renameConnectionError) =>
        patch({ renameConnectionError, renameConnectionSucceeded: false }),
      success: copy.connection.renameSuccess,
    });
    patch({ isRenamingConnection: false });
  }

  return { handleCreateConnection, handleRenameConnection };
}
