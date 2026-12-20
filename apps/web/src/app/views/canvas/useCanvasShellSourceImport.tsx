/** Owned concern: connect the current Canvas import command to its scoped dialog and provider. */
import { useEffect, useMemo, useRef } from 'react';
import { DEFAULT_SOURCE_IMPORT_ENTRY } from '../../components/sourceImportWizard/constants';
import { getSourceImportContributions, getSourceImportOptions } from '../../plugins/registry';
import type { CanvasContextMenuPosition } from './canvasInteractionCommandSurface';
import {
  type CanvasShellOpenDataRegistryCommand,
  type CanvasShellProps,
} from './canvasShell.types';
import { CanvasSourceImportDialogHost } from './CanvasSourceImportDialogHost';
import { useCanvasSourceImportDialogState } from './useCanvasSourceImportDialogState';

export function useCanvasShellSourceImport({
  activeCanvasId,
  scope,
  runtimeCapabilities,
  canOpenSourceImport,
  continuation,
  onComplete,
}: Readonly<{
  activeCanvasId: CanvasShellProps['panels']['activeCanvasId'];
  scope: CanvasShellProps['panels']['inspectorAuthoring']['workspaceScope'];
  runtimeCapabilities: CanvasShellProps['panels']['runtimeCapabilities'];
  canOpenSourceImport: CanvasShellProps['layout']['canOpenSourceImport'];
  continuation: CanvasShellProps['sourceImportContinuation'];
  onComplete: CanvasShellProps['graphCommands']['onSourceImportComplete'];
}>) {
  const options = useMemo(() => getSourceImportOptions(runtimeCapabilities), [runtimeCapabilities]);
  const contributions = useMemo(
    () => getSourceImportContributions(runtimeCapabilities),
    [runtimeCapabilities]
  );
  const available = canOpenSourceImport && contributions.length > 0;
  const ownerKey = JSON.stringify([
    scope?.tenantId,
    scope?.projectId,
    scope?.environmentId,
    activeCanvasId,
  ]);
  const dialog = useCanvasSourceImportDialogState(available, ownerKey);
  const initialSelection = continuation?.initialSelection;
  const autoOpen = continuation?.autoOpen;
  const retainedOwner = useRef({ selection: initialSelection, ownerKey });
  if (retainedOwner.current.selection !== initialSelection) {
    retainedOwner.current = { selection: initialSelection, ownerKey };
  }
  const retainedSelection =
    retainedOwner.current.ownerKey === ownerKey ? initialSelection : undefined;
  const openRequest = dialog.openCommand;

  useEffect(() => {
    if (autoOpen && retainedSelection != null) {
      openRequest?.({ intent: 'import-sources', initialSelection: retainedSelection });
    }
  }, [autoOpen, openRequest, retainedSelection]);

  const open = useMemo<CanvasShellOpenDataRegistryCommand | undefined>(() => {
    if (openRequest == null) return undefined;
    return (request = DEFAULT_SOURCE_IMPORT_ENTRY) => {
      if (request.intent === 'manage-connections') {
        openRequest(request);
        return;
      }
      openRequest({
        ...request,
        initialSelection:
          request.initialSelection ?? (request.requireColumns ? undefined : retainedSelection),
      });
    };
  }, [openRequest, retainedSelection]);

  const manageConnections = useMemo(
    () => (open == null ? undefined : () => open({ intent: 'manage-connections' })),
    [open]
  );

  const openFromContext =
    openRequest == null
      ? undefined
      : (position?: CanvasContextMenuPosition) =>
          openRequest({
            intent: 'import-sources',
            ...(position == null ? {} : { placement: { canvasPosition: position } }),
          });

  function continuationFor(
    request: NonNullable<typeof dialog.request>
  ): CanvasShellProps['sourceImportContinuation'] {
    if (request.intent !== 'import-sources' || retainedSelection == null) return;
    return request.initialSelection === retainedSelection ? continuation : undefined;
  }

  function completeImport(
    request: NonNullable<typeof dialog.request>,
    ...args: Parameters<typeof onComplete>
  ): void {
    if (request.intent !== 'import-sources' || !dialog.isCurrent(request)) return;
    onComplete(...args);
    const [{ outcome }] = args;
    if (outcome.kind === 'graph-draft') request.onGraphSourcesImported?.(outcome.importedNodeIds);
    if (outcome.kind === 'dbt-project-files') continuationFor(request)?.onComplete(args[0]);
  }

  function dismiss(request: NonNullable<typeof dialog.request>): void {
    if (!dialog.isCurrent(request)) return;
    continuationFor(request)?.onDismiss();
    dialog.close();
  }

  function renderTask(restoreContextFocus: () => void): JSX.Element | null {
    const request = dialog.request;
    if (activeCanvasId == null || request == null) return null;
    const isImport = request.intent === 'import-sources';
    return (
      <CanvasSourceImportDialogHost
        open
        canvasId={activeCanvasId}
        onClose={() => dismiss(request)}
        onRestoreFocus={isImport ? restoreContextFocus : () => dialog.restoreFocus(request)}
        onComplete={(result, placement) => completeImport(request, result, placement)}
        sourceImportOptions={options}
        entry={request}
        placement={isImport ? request.placement : undefined}
      />
    );
  }

  return {
    available,
    open,
    openFromContext,
    manageConnections,
    renderTask,
  };
}
