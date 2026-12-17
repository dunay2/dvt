/** Keep edits and asynchronous UI receipts owned by the workspace and entry that opened them. */
import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
import type { SourceImportOptionContribution } from '../../plugins/registry';
import {
  useWarehouseConnectionCatalogCache,
  type WarehouseConnectionCatalogScope,
} from '../../queries/warehouseConnectionQueries';
import { DEFAULT_SOURCE_IMPORT_ENTRY } from './constants';
import {
  applySourceImportOptionDefaults,
  initializeSourceImportEntry,
} from './sourceImportWizardModel';
import type { SourceImportWizardEntry, SourceImportWizardState } from './types';

export type SourceImportSessionOptions = Readonly<{
  open: boolean;
  canvasId?: string;
  sourceImportOptions: readonly SourceImportOptionContribution[];
  entry?: SourceImportWizardEntry;
}>;

export function emptySourceCatalogue() {
  return {
    sourceObjects: [],
    sourceObjectSchemas: [],
    sourceObjectSchemaListPage: { loaded: false, loading: false, nextCursor: null },
    sourceObjectSchemaPages: {},
    sourceObjectSearchPage: { query: '', loading: false, nextCursor: null },
    sourceObjectSearchObjectIds: [],
    activeSourceObjectKey: null,
    sourceObjectSearchQuery: '',
  };
}

const initialState: SourceImportWizardState = {
  currentStep: 'connection',
  selectedConnection: null,
  createConnectionFormOpen: false,
  createConnectionForm: {
    name: '',
    type: 'postgres',
    database: '',
    credentialRef: '',
  },
  renameConnectionFormOpen: false,
  renameConnectionForm: { name: '' },
  ...emptySourceCatalogue(),
  groupingStrategy: 'schema',
  includeColumns: false,
  addTests: false,
  addFreshness: false,
  isProcessing: false,
  isCreatingConnection: false,
  isRenamingConnection: false,
  loadError: null,
  createConnectionError: null,
  renameConnectionError: null,
  renameConnectionSucceeded: false,
  importResult: null,
};

type RequestOwner = Readonly<{ open: boolean; contextKey: string; entry: SourceImportWizardEntry }>;

function useCurrentRequest(
  owner: RequestOwner,
  currentScope: WarehouseConnectionCatalogScope,
  connectionCache: ReturnType<typeof useWarehouseConnectionCatalogCache>
) {
  const currentOwner = useRef(owner);
  currentOwner.current = owner;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const isCurrentRequest = useCallback(
    () =>
      mounted.current &&
      owner.open &&
      currentOwner.current === owner &&
      connectionCache.isCurrentScope(currentScope),
    [owner, connectionCache, currentScope]
  );
  return isCurrentRequest;
}

function initializeSourceImportSession(
  options: SourceImportSessionOptions['sourceImportOptions'],
  entry: SourceImportWizardEntry
): SourceImportWizardState {
  const defaults = applySourceImportOptionDefaults(initialState, options);
  if (entry.intent === 'manage-connections' && entry.createOnOpen)
    return { ...defaults, createConnectionFormOpen: true };
  if (entry.intent === 'import-sources' && entry.requireColumns)
    return initializeSourceImportEntry({ ...defaults, includeColumns: true }, entry);
  return initializeSourceImportEntry(defaults, entry);
}

function useScopedEntry(
  entry: SourceImportWizardEntry,
  contextKey: string
): SourceImportWizardEntry {
  const entryScope = useRef({ entry, contextKey });
  if (entryScope.current.entry !== entry) entryScope.current = { entry, contextKey };
  return entry.intent === 'manage-connections' || entryScope.current.contextKey === contextKey
    ? entry
    : DEFAULT_SOURCE_IMPORT_ENTRY;
}

export function useSourceImportSession({
  open,
  canvasId,
  sourceImportOptions,
  entry = DEFAULT_SOURCE_IMPORT_ENTRY,
}: SourceImportSessionOptions) {
  const connectionCache = useWarehouseConnectionCatalogCache();
  const selectedScope = connectionCache.captureScope();
  const currentScope = useMemo(
    () => ({
      tenantId: selectedScope.tenantId,
      projectId: selectedScope.projectId,
      environmentId: selectedScope.environmentId,
    }),
    [selectedScope.tenantId, selectedScope.projectId, selectedScope.environmentId]
  );
  const contextKey = JSON.stringify([
    canvasId,
    currentScope.tenantId,
    currentScope.projectId,
    currentScope.environmentId,
  ]);
  const currentEntry = useScopedEntry(entry, contextKey);
  const initialWizardState = useMemo(
    () => initializeSourceImportSession(sourceImportOptions, currentEntry),
    [sourceImportOptions, currentEntry]
  );
  const owner = useMemo(() => ({ entry, contextKey, open }), [entry, contextKey, open]);
  const isCurrentRequest = useCurrentRequest(owner, currentScope, connectionCache);
  const [sessionState, setSessionState] = useState({ owner, value: initialWizardState });
  const state = sessionState.owner === owner ? sessionState.value : initialWizardState;
  const setState = useCallback(
    (update: SetStateAction<SourceImportWizardState>) => {
      if (!isCurrentRequest()) return;
      setSessionState((current) => {
        if (!isCurrentRequest()) return current;
        const value = current.owner === owner ? current.value : initialWizardState;
        return { owner, value: typeof update === 'function' ? update(value) : update };
      });
    },
    [owner, initialWizardState, isCurrentRequest]
  );
  const patch = (changes: Partial<SourceImportWizardState>) =>
    setState((previous) => ({ ...previous, ...changes }));
  return {
    state,
    setState,
    patch,
    owner,
    currentScope,
    connectionCache,
    currentEntry,
    initialWizardState,
    isCurrentRequest,
  };
}

export type SourceImportSession = ReturnType<typeof useSourceImportSession>;
