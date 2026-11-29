/** Issue retry-safe imports only for the current validated catalog selection. */
import { useRef } from 'react';
import { toast } from 'sonner';
import type { ImportSourcesResult, IWarehouseSourceImportPort } from '../../ports/workspace';
import { resolveSourceImportFailureMessage, useSourceImportLocalization } from './copy';
import {
  buildSourceImportCommand,
  resolveSourceImportCommandIdentity,
  type SourceImportCommandIdentity,
} from './sourceImportCommandModel';
import { buildSourceImportFailure, type SourceImportWizardState } from './types';
import type { SourceImportSession } from './useSourceImportSession';
import type { SourceImportCatalogue } from './useSourceImportCatalogue';

function sourceImportDraft(
  canvasId: string,
  connectionId: string,
  state: SourceImportWizardState,
  catalogue: SourceImportCatalogue
) {
  return {
    canvasId,
    connectionId,
    objects: catalogue.selectedSourceObjects.map((sourceObject) => ({
      objectId: sourceObject.objectId,
    })),
    groupingStrategy: state.groupingStrategy,
    includeColumns: state.includeColumns,
    addTests: state.addTests,
    addFreshness: state.addFreshness,
    ...(catalogue.dbtSourceTargetMatch == null
      ? {}
      : { existingDbtSourceTargets: [...catalogue.dbtSourceTargetMatch.targets] }),
  };
}

export function useSourceImportSubmission(
  { owner, state, setState, isCurrentRequest, currentEntry }: SourceImportSession,
  catalogue: SourceImportCatalogue,
  canvasId: string,
  warehouseSourceImport: IWarehouseSourceImportPort,
  onComplete?: (result: ImportSourcesResult) => void
) {
  const { copy } = useSourceImportLocalization();
  const pendingImportIdentity = useRef<{
    owner: typeof owner;
    value: SourceImportCommandIdentity;
  } | null>(null);
  const canImport =
    currentEntry.intent === 'import-sources' &&
    state.selectedConnection != null &&
    catalogue.catalogueState.status === 'succeeded' &&
    catalogue.selectedCount > 0 &&
    catalogue.dbtSourceBindingReady &&
    !state.isProcessing;

  function issueImport(draft: ReturnType<typeof sourceImportDraft>) {
    const pending = pendingImportIdentity.current;
    const identity = resolveSourceImportCommandIdentity(
      draft,
      pending?.owner === owner ? pending.value : null
    );
    pendingImportIdentity.current = { owner, value: identity };
    return warehouseSourceImport.importSources(buildSourceImportCommand(draft, identity));
  }

  const handleImport = async () => {
    if (!isCurrentRequest()) return;
    if (!state.selectedConnection) {
      setState((prev) => ({
        ...prev,
        loadError: buildSourceImportFailure('select-connection'),
      }));
      return;
    }
    if (!canImport) return;
    setState((prev) => ({ ...prev, isProcessing: true, loadError: null }));
    try {
      const commandDraft = sourceImportDraft(canvasId, state.selectedConnection, state, catalogue);
      const result = await issueImport(commandDraft);
      if (!isCurrentRequest()) return;
      pendingImportIdentity.current = null;
      setState((prev) => ({
        ...prev,
        importResult: result,
        currentStep: 'result',
      }));
      onComplete?.(result);
      toast.success(copy.importSuccess);
    } catch (error) {
      if (!isCurrentRequest()) return;
      const failure = buildSourceImportFailure('import-sources', error);
      setState((prev) => ({ ...prev, loadError: failure }));
      toast.error(resolveSourceImportFailureMessage(copy, failure));
    } finally {
      setState((prev) => ({ ...prev, isProcessing: false }));
    }
  };

  return { canImport, handleImport };
}
