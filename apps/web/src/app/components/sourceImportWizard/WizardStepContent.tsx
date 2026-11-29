import { resolveSourceImportFailureMessage, useSourceImportLocalization } from './copy';
import { Card } from '../ui/card';
import { WarehouseConnectionControls } from './WarehouseConnectionControls';
import { ResultStep } from './ResultStep';
import { ReviewStep } from './ReviewStep';
import { SelectionStep } from './SelectionStep';
import { SourceImportMetadataPanel } from './SourceImportMetadataPanel';
import type { SourceImportWizardController } from './useSourceImportWizard';

interface WizardStepContentProps {
  controller: SourceImportWizardController;
}

function useCatalogueError(controller: SourceImportWizardController) {
  const { copy } = useSourceImportLocalization();
  const failure = controller.state.loadError ?? controller.cataloguePageFailure;
  return { copy, loadError: resolveSourceImportFailureMessage(copy, failure) };
}

function Browse({ controller }: WizardStepContentProps) {
  const { state } = controller;
  const { loadError } = useCatalogueError(controller);
  return (
    <div id="source-import-section-browse">
      <SelectionStep
        connectionId={state.selectedConnection || undefined}
        connectionName={controller.selectedConnectionObject?.name}
        onChangeConnection={() => controller.setCurrentSection('connections')}
        sourceObjects={state.sourceObjects}
        sourceObjectSchemas={state.sourceObjectSchemas}
        sourceObjectSchemaListPage={state.sourceObjectSchemaListPage}
        sourceObjectSchemaPages={state.sourceObjectSchemaPages}
        sourceObjectSearchPage={state.sourceObjectSearchPage}
        sourceObjectSearchObjectIds={state.sourceObjectSearchObjectIds}
        selectedCount={controller.selectedCount}
        activeSourceObjectKey={state.activeSourceObjectKey}
        sourceObjectSearchQuery={state.sourceObjectSearchQuery}
        isLoadingSourceObjects={state.isLoadingSourceObjects}
        loadError={loadError}
        onSourceObjectSearchQueryChange={controller.setSourceObjectSearchQuery}
        onActivateSourceObject={controller.activateSourceObject}
        onExpandSchema={(schema) => {
          void controller.loadSourceObjectSchemaPage(schema);
        }}
        onLoadMoreSchema={(schema, cursor) => {
          void controller.loadSourceObjectSchemaPage(schema, cursor);
        }}
        onLoadMoreSchemas={(cursor) => {
          void controller.loadMoreSourceObjectSchemas(cursor);
        }}
        onLoadMoreSearchResults={(cursor) => {
          void controller.loadMoreSourceObjectSearchResults(cursor);
        }}
        onToggleDatabase={controller.toggleDatabase}
        onToggleSchema={controller.toggleSchema}
        onToggleSourceObject={controller.toggleSourceObject}
      />
    </div>
  );
}

function Metadata({ controller }: WizardStepContentProps) {
  const { state } = controller;
  const hasSelectedSourceObjects = controller.selectedSourceObjects.length > 0;
  const metadataSourceObjects = hasSelectedSourceObjects
    ? controller.selectedSourceObjects
    : controller.activeSourceObject
      ? [controller.activeSourceObject]
      : [];
  return (
    <SourceImportMetadataPanel
      sourceObjects={metadataSourceObjects}
      activeSourceObjectKey={state.activeSourceObjectKey}
      scope={hasSelectedSourceObjects ? 'selected' : 'active'}
      groupingStrategy={state.groupingStrategy}
      sourceImportOptions={controller.sourceImportOptions}
      sourceImportOptionValues={controller.sourceImportOptionValues}
      onGroupingChange={controller.setGroupingStrategy}
      onSourceImportOptionChange={controller.setSourceImportOption}
    />
  );
}

function Review({ controller }: WizardStepContentProps) {
  const { state } = controller;
  const { copy, loadError } = useCatalogueError(controller);
  return (
    <div id="source-import-section-selected" className="space-y-4">
      {loadError ? (
        <Card className="border-red-700 bg-red-950/30 p-3 text-sm text-red-200">{loadError}</Card>
      ) : null}
      <ReviewStep
        sourceObjects={state.sourceObjects}
        selectedCount={controller.selectedCount}
        groupingStrategy={state.groupingStrategy}
        selectedConnectionName={
          controller.selectedConnectionObject?.name ?? copy.selectConnectionError
        }
        sourceImportOptions={controller.sourceImportOptions}
        sourceImportOptionValues={controller.sourceImportOptionValues}
        onRemoveSourceObject={controller.toggleSourceObject}
      />
    </div>
  );
}

function Result({ controller: { state } }: WizardStepContentProps) {
  return state.importResult ? <ResultStep result={state.importResult} /> : null;
}

const steps = {
  connection: WarehouseConnectionControls,
  selection: Browse,
  grouping: Metadata,
  options: Metadata,
  review: Review,
  result: Result,
};

export function WizardStepContent({ controller }: WizardStepContentProps) {
  const Step = steps[controller.state.currentStep];
  return <Step controller={controller} />;
}
