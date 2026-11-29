/** Discover the selected connection's objects and verify any requested dbt source binding. */
import { useMemo } from 'react';
import type { IWarehouseSourceImportPort } from '../../ports/workspace';
import {
  buildSourceImportOptionValues,
  getSelectedSourceObjects,
  matchRequestedDbtSourceTargets,
  resolveActiveSourceObject,
  resolveSectionForStep,
  type RequestedDbtSourceTargetMatch,
} from './sourceImportWizardModel';
import {
  buildSourceImportFailure,
  type SelectableSourceObject,
  type SourceImportInitialSelection,
} from './types';
import type { SourceImportSession } from './useSourceImportSession';
import { useSourceCatalogLoader } from './useSourceImportWizardDataLoaders';

function matchesRequestedSelection(
  dbtSourceBinding: Extract<SourceImportInitialSelection, { kind: 'dbt-source-binding' }> | null,
  dbtSourceTargetMatch: RequestedDbtSourceTargetMatch | null,
  selectedSourceObjects: readonly SelectableSourceObject[]
): boolean {
  if (dbtSourceBinding == null || dbtSourceTargetMatch == null) return true;
  const selectedObjectIds = new Set(
    selectedSourceObjects.map((sourceObject) => sourceObject.objectId)
  );
  return (
    dbtSourceTargetMatch.unmatchedSourceUniqueIds.length === 0 &&
    dbtSourceTargetMatch.targets.length === dbtSourceBinding.sourceTableDeclarations.length &&
    selectedObjectIds.size === dbtSourceTargetMatch.objectIds.length &&
    dbtSourceTargetMatch.objectIds.every((objectId) => selectedObjectIds.has(objectId))
  );
}

function entrySelections(currentEntry: SourceImportSession['currentEntry']) {
  const currentInitialSelection =
    currentEntry.intent === 'import-sources' ? currentEntry.initialSelection : undefined;
  const dbtSourceBinding =
    currentInitialSelection?.kind === 'dbt-source-binding' ? currentInitialSelection : null;
  const catalogInitialSelection =
    currentInitialSelection != null && currentInitialSelection.kind !== 'dbt-source-binding'
      ? currentInitialSelection
      : null;
  return { dbtSourceBinding, catalogInitialSelection };
}

function useImportBinding(
  { currentEntry, state }: SourceImportSession,
  selectedSourceObjects: readonly SelectableSourceObject[]
) {
  const { dbtSourceBinding, catalogInitialSelection } = entrySelections(currentEntry);
  const initiallySelectedSourceObjectsForConnection =
    state.selectedConnection === catalogInitialSelection?.connectionId
      ? catalogInitialSelection.sourceObjects
      : undefined;
  const dbtSourceTargetMatch = useMemo(
    () =>
      dbtSourceBinding == null
        ? null
        : matchRequestedDbtSourceTargets(
            dbtSourceBinding.sourceTableDeclarations,
            state.sourceObjects
          ),
    [dbtSourceBinding, state.sourceObjects]
  );
  const dbtSourceBindingReady = matchesRequestedSelection(
    dbtSourceBinding,
    dbtSourceTargetMatch,
    selectedSourceObjects
  );

  return {
    dbtSourceBinding,
    dbtSourceTargetMatch,
    dbtSourceBindingReady,
    initiallySelectedSourceObjectsForConnection,
  };
}

export function useSourceImportCatalogue(
  session: SourceImportSession,
  warehouseSourceImport: IWarehouseSourceImportPort
) {
  const {
    state,
    currentEntry,
    setState,
    owner: { open },
  } = session;
  const selectedSourceObjects = useMemo(
    () => getSelectedSourceObjects(state.sourceObjects),
    [state.sourceObjects]
  );
  const selectedCount = selectedSourceObjects.length;
  const activeSourceObject = useMemo(
    () => resolveActiveSourceObject(state.sourceObjects, state.activeSourceObjectKey),
    [state.activeSourceObjectKey, state.sourceObjects]
  );
  const activeSection = resolveSectionForStep(state.currentStep);
  const sourceImportOptionValues = useMemo(
    () => buildSourceImportOptionValues(state),
    [state.includeColumns, state.addTests, state.addFreshness]
  );
  const {
    dbtSourceBinding,
    dbtSourceTargetMatch,
    dbtSourceBindingReady,
    initiallySelectedSourceObjectsForConnection,
  } = useImportBinding(session, selectedSourceObjects);
  const {
    loadSchemaPage,
    loadMoreSchemas,
    loadSearchPage,
    catalogueState,
    catalogueRecovery: queryRecovery,
    cataloguePageFailure,
  } = useSourceCatalogLoader({
    open: open && (currentEntry.intent === 'import-sources' || activeSection !== 'connections'),
    selectedConnection: state.selectedConnection,
    sourceObjectSearchQuery: state.sourceObjectSearchQuery,
    initiallySelectedSourceObjects: initiallySelectedSourceObjectsForConnection,
    requestedDbtSourceDeclarations: dbtSourceBinding?.sourceTableDeclarations,
    warehouseSourceImport,
    setState,
  });

  const catalogueRecovery = {
    ...queryRecovery,
    failure:
      queryRecovery.failure ??
      (catalogueState.status === 'succeeded' && !dbtSourceBindingReady
        ? buildSourceImportFailure('match-dbt-source-tables')
        : null),
  };

  return {
    activeSection,
    activeSourceObject,
    selectedCount,
    selectedSourceObjects,
    dbtSourceBindingReady,
    dbtSourceBinding,
    dbtSourceTargetMatch,
    catalogueState,
    catalogueRecovery,
    cataloguePageFailure,
    sourceImportOptionValues,
    loadSchemaPage,
    loadMoreSchemas,
    loadSearchPage,
  };
}
export type SourceImportCatalogue = ReturnType<typeof useSourceImportCatalogue>;
