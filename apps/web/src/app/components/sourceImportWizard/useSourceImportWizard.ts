/** Coordinate navigation, catalog selection and submission for the source import workflow. */
import { useEffect } from 'react';
import { toast } from 'sonner';
import type { ImportSourcesResult } from '../../ports/workspace';
import type { SourceImportOptionId } from '../../plugins/registry';
import { useSourceImportLocalization } from './copy';
import { sourceImportObjectActions } from './sourceImportObjectActions';
import {
  canEnterSourceImportSection,
  canProceedForStep,
  getNextStep,
  getPreviousStep,
  resolveStepForSection,
} from './sourceImportWizardModel';
import { useSourceImportCatalogue } from './useSourceImportCatalogue';
import { useSourceImportSubmission } from './useSourceImportSubmission';
import {
  useWarehouseConnectionEditor,
  type WarehouseConnectionEditorOptions,
} from './useWarehouseConnectionEditor';
import type { SourceImportGroupingStrategy, SourceImportSection, WizardStep } from './types';

interface UseSourceImportWizardParams extends WarehouseConnectionEditorOptions {
  canvasId: string;
  onComplete?: (result: ImportSourcesResult) => void;
  onClose?: () => void;
}

export function useSourceImportWizard(options: UseSourceImportWizardParams) {
  const { copy } = useSourceImportLocalization();
  const { controller: connections, session } = useWarehouseConnectionEditor(options);
  const { state, setState, initialWizardState, patch } = session;
  const catalogue = useSourceImportCatalogue(session, options.warehouseSourceImport);
  const { selectedCount, activeSourceObject } = catalogue;
  const submission = useSourceImportSubmission(
    session,
    catalogue,
    options.canvasId,
    options.warehouseSourceImport,
    options.onComplete
  );
  useEffect(() => {
    setState((prev) => ({
      ...prev,
      includeColumns: initialWizardState.includeColumns,
      addTests: initialWizardState.addTests,
      addFreshness: initialWizardState.addFreshness,
    }));
  }, [initialWizardState, setState]);
  const setCurrentStep = (currentStep: WizardStep) => patch({ currentStep });
  const canEnterSection = (section: SourceImportSection) =>
    canEnterSourceImportSection(
      section,
      state.selectedConnection,
      selectedCount,
      activeSourceObject != null
    );
  const setCurrentSection = (section: SourceImportSection) => {
    if (canEnterSection(section)) setCurrentStep(resolveStepForSection(section));
  };

  const handleNext = () => {
    if (state.currentStep === 'connection' && !state.selectedConnection) {
      toast.error(copy.selectConnectionError);
      return;
    }
    if (state.currentStep === 'selection' && selectedCount === 0) {
      toast.error(copy.selectAtLeastOneObjectError);
      return;
    }
    setCurrentStep(getNextStep(state.currentStep));
  };

  const handleBack = () => setCurrentStep(getPreviousStep(state.currentStep));

  function setSourceObjectSearchQuery(sourceObjectSearchQuery: string) {
    patch({
      sourceObjectSearchQuery,
      sourceObjectSearchObjectIds: [],
      sourceObjectSearchPage: {
        query: sourceObjectSearchQuery.trim(),
        loading: false,
        nextCursor: null,
      },
    });
  }

  return {
    ...connections,
    ...submission,
    ...sourceImportObjectActions(setState, catalogue.dbtSourceBinding != null),
    state: {
      ...connections.state,
      isLoadingSourceObjects: catalogue.catalogueState.status === 'loading',
    },
    catalogueRecovery: catalogue.catalogueRecovery,
    cataloguePageFailure: catalogue.cataloguePageFailure,
    selectedCount,
    selectedSourceObjects: catalogue.selectedSourceObjects,
    activeSourceObject,
    activeSection: catalogue.activeSection,
    sourceImportOptions:
      session.currentEntry.intent === 'import-sources' && session.currentEntry.requireColumns
        ? options.sourceImportOptions.filter(({ id }) => id !== 'includeColumns')
        : options.sourceImportOptions,
    sourceImportOptionValues: catalogue.sourceImportOptionValues,
    canProceed: canProceedForStep(state.currentStep, state.selectedConnection, selectedCount),
    canEnterSection,
    setCurrentSection,
    setGroupingStrategy: (groupingStrategy: SourceImportGroupingStrategy) =>
      patch({ groupingStrategy }),
    setIncludeColumns: (includeColumns: boolean) => patch({ includeColumns }),
    setAddTests: (addTests: boolean) => patch({ addTests }),
    setAddFreshness: (addFreshness: boolean) => patch({ addFreshness }),
    setSourceImportOption: (optionId: SourceImportOptionId, value: boolean) =>
      patch({ [optionId]: value }),
    setSourceObjectSearchQuery,
    loadSourceObjectSchemaPage: catalogue.loadSchemaPage,
    loadMoreSourceObjectSchemas: catalogue.loadMoreSchemas,
    loadMoreSourceObjectSearchResults: (cursor: string) =>
      catalogue.loadSearchPage(state.sourceObjectSearchQuery.trim(), cursor),
    handleNext,
    handleBack,
    handleComplete() {
      options.onClose?.();
      setState(initialWizardState);
    },
  };
}

export type SourceImportWizardController = ReturnType<typeof useSourceImportWizard>;
