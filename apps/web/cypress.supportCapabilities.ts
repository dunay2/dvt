/**
 * Owned concern: declare exact browser support ownership and complete execution boundaries.
 * @baseline GH-3881: Code helper admission uses the existing governed browser registry.
 * @decision Keep ownership data separate from query composition and command construction.
 * @consequence Unknown paths still reject; changes to these owners require every runtime.
 */
import {
  WEB_CYPRESS_CAPABILITIES as CAPABILITIES,
  type WebCypressCapability,
} from './cypress.catalog';

const MODEL_SESSION_CONSUMER = {
  controlledSpecs: ['apps/web/cypress/e2e/canvas/canvas-model-session.cy.ts'],
} as const;

const WORKSHEET_CONSUMER = {
  controlledSpecs: ['apps/web/cypress/e2e/sql/sql-worksheet.cy.ts'],
} as const;

const SCREEN_COMPOSITION_CONSUMER = {
  controlledSpecs: ['apps/web/cypress/e2e/shell/canvas-workbench-screen-composition.cy.ts'],
} as const;

const PROJECT_MANAGEMENT_CONSUMER = {
  controlledSpecs: ['apps/web/cypress/e2e/shell/project-onboarding.cy.ts'],
} as const;

const WORKBENCH_SLOTS = {
  controlledSpecs: ['apps/web/cypress/e2e/shell/route-workbench-slots.cy.ts'],
} as const;

const CANVAS_PORT_CONSUMERS = {
  controlledSpecs: [
    'apps/web/cypress/e2e/canvas/canvas-node-ports.cy.ts',
    'apps/web/cypress/e2e/shell/canvas-workbench-coarse-pointer.cy.ts',
  ],
} as const;

type BrowserCoverage =
  readonly WebCypressCapability[] | Readonly<{ controlledSpecs: readonly string[] }>;

export const SUPPORT_CAPABILITIES: Readonly<Record<string, BrowserCoverage>> = {
  'apps/web/src/app/components/canvas/CanvasNodePortHandle.module.css': CANVAS_PORT_CONSUMERS,
  'apps/web/src/app/components/canvas/CanvasNodePortHandle.tsx': CANVAS_PORT_CONSUMERS,
  'apps/web/src/app/views/projects/ProjectsView.tsx': PROJECT_MANAGEMENT_CONSUMER,
  'apps/web/src/app/views/projects/ProjectsView.module.css': PROJECT_MANAGEMENT_CONSUMER,
  'apps/web/src/app/views/projects/ProjectManagementList.tsx': PROJECT_MANAGEMENT_CONSUMER,
  'apps/web/src/app/views/projects/ProjectManagementDetail.tsx': PROJECT_MANAGEMENT_CONSUMER,
  'apps/web/src/app/views/projects/ProjectEnvironmentResources.tsx': PROJECT_MANAGEMENT_CONSUMER,
  'apps/web/src/app/views/projects/projectManagementModel.ts': PROJECT_MANAGEMENT_CONSUMER,
  'apps/web/src/app/views/projects/projectManagementCopy.ts': PROJECT_MANAGEMENT_CONSUMER,
  'apps/web/src/app/views/projects/useManagedProjectCatalog.ts': PROJECT_MANAGEMENT_CONSUMER,
  'apps/web/src/app/views/projects/useProjectsManagement.ts': PROJECT_MANAGEMENT_CONSUMER,
  'apps/web/cypress/support/canvasHappyPathCatalog.ts': {
    controlledSpecs: ['apps/web/cypress/e2e/canvas/canvas-happy-path-draggable.cy.ts'],
  },
  'apps/web/cypress/support/canvasHappyPathFileModels.ts': {
    controlledSpecs: ['apps/web/cypress/e2e/canvas/canvas-happy-path-draggable.cy.ts'],
  },
  'apps/web/cypress/support/canvasHappyPathTextSelection.ts': {
    controlledSpecs: [
      'apps/web/cypress/e2e/canvas/canvas-happy-path-draggable.cy.ts',
      'apps/web/cypress/e2e/shell/shell-context-menu.cy.ts',
    ],
  },
  'apps/web/cypress/support/canvasHappyPathPlacement.ts': {
    controlledSpecs: ['apps/web/cypress/e2e/canvas/canvas-happy-path-draggable.cy.ts'],
  },
  'apps/web/src/app/plugins/graph/GraphNodeColumnViews.tsx': ['available'],
  'apps/web/src/app/plugins/graph/GraphNodeColumnViews.module.css': ['available'],
  'apps/web/cypress/support/dbtModelComposition.ts': {
    controlledSpecs: [
      'apps/web/cypress/e2e/canvas/canvas-model-composition.cy.ts',
      ...WORKSHEET_CONSUMER.controlledSpecs,
    ],
  },
  'apps/web/cypress/support/literalModelConversion.ts': WORKSHEET_CONSUMER,
  'apps/web/cypress/support/sqlWorksheetScenario.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/worksheetCanvasModel.test-fixtures.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/canvas/canvasModelLayoutSignatures.ts': {
    controlledSpecs: ['apps/web/cypress/e2e/canvas/canvas-model-sql-authoring.cy.ts'],
  },
  'apps/web/src/app/views/canvas/canvasModelLayoutReconciliation.ts': {
    controlledSpecs: [
      'apps/web/cypress/e2e/canvas/canvas-model-sql-authoring.cy.ts',
      'apps/web/cypress/e2e/canvas/canvas-relational-card-cancellation.cy.ts',
    ],
  },
  'apps/web/src/app/views/canvas/model-sql/useCanvasModelSqlLayout.ts': {
    controlledSpecs: [
      'apps/web/cypress/e2e/canvas/canvas-model-sql-authoring.cy.ts',
      'apps/web/cypress/e2e/canvas/canvas-relational-card-cancellation.cy.ts',
    ],
  },
  'apps/web/src/app/views/canvas/model-sql/modelSqlApplyCommand.ts': {
    controlledSpecs: ['apps/web/cypress/e2e/canvas/canvas-model-sql-authoring.cy.ts'],
  },
  'apps/web/src/app/views/canvas/canvasRelationalUnplacedCards.ts': {
    controlledSpecs: ['apps/web/cypress/e2e/canvas/canvas-model-sql-authoring.cy.ts'],
  },
  'apps/web/src/app/views/canvas/CanvasModelLayoutSession.tsx': {
    controlledSpecs: [
      'apps/web/cypress/e2e/canvas/canvas-model-sql-authoring.cy.ts',
      'apps/web/cypress/e2e/canvas/canvas-relational-layout-persistence.cy.ts',
      'apps/web/cypress/e2e/canvas/canvas-relational-card-cancellation.cy.ts',
    ],
  },
  'apps/web/src/app/views/SqlView.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/canvas/CanvasOperationalDrawer.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheet.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetHeader.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetActions.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetWorkbench.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetOutputPanel.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetOutputContent.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetDrawer.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/useWorkspaceSqlWorksheet.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetExecutionDetails.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetNotices.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheet.module.css': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetOutput.module.css': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetToolbar.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetMonaco.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetExplorer.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetResults.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetHistory.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetMetrics.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetMetrics.module.css': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/sqlWorksheetExecutionMetrics.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/useSqlWorksheet.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/useSqlWorksheetCatalogue.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/useSqlWorksheetProjectCatalogue.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/useSqlWorksheetReferences.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/sqlWorksheet.types.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/queries/warehouseCatalogue.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/queries/useWarehouseCatalogue.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/sqlWorksheetCopy.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/sqlWorksheetState.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/sqlWorksheetInsertions.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/sqlWorksheetDbtModels.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetConversion.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/SqlWorksheetConversion.module.css': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/sqlConversionMessages.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/WorksheetCanvasModelForm.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/useWorksheetCanvasModel.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/useWorksheetCanvasPublication.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/worksheetCanvasModelMessages.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/sql/worksheetCanvasModelRequest.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/code/SqlWorksheetFiles.tsx': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/code/SqlWorksheetFiles.module.css': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/code/sqlWorksheetFileAccess.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/views/code/sqlWorksheetFileMessages.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/ports/sqlWorksheet.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/services/sql/sqlWorksheet.api.ts': WORKSHEET_CONSUMER,
  'apps/web/src/app/services/sql/sqlWorksheetResponses.ts': WORKSHEET_CONSUMER,
  'apps/web/cypress.config.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/node/dbtAirflow.ts': ['available'],
  'apps/web/cypress/node/dbtAirflowDag.py': ['available'],
  'apps/web/cypress/node/dbtAirflowReceipt.ts': ['available'],
  'apps/web/cypress/node/dbtAirflowRequest.ts': ['available'],
  'apps/web/cypress/node/dbtProjectRevision.ts': ['available'],
  'apps/web/cypress/node/chromiumNetworkDiagnostics.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/node/chromiumNetworkProjection.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/node/chromiumCaptureSyntax.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/node/chromiumProcessLogProjection.ts': [
    'controlled',
    'available',
    'unavailable',
  ],
  'apps/web/cypress/node/chromiumNetworkEvidence.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/node/chromiumProcessObserver.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/node/linuxChromiumProcessObserver.py': ['available'],
  'apps/web/cypress/node/linuxChromiumProcessProtocol.py': ['available'],
  'apps/web/cypress/node/linuxChromiumSignalTrace.py': ['available'],
  'apps/web/cypress/node/linuxChromiumOomJournal.py': ['available'],
  'scripts/live-proof-web-runtime.cjs': ['available', 'unavailable'],
  'apps/web/cypress/support/canvasExecutionSelection.ts': [
    'controlled',
    'available',
    'unavailable',
  ],
  'apps/web/cypress/support/canvasNodeInteraction.ts': CAPABILITIES,
  'apps/web/cypress/support/canvasEdgeEndpoint.ts': ['controlled', 'available'],
  'apps/web/cypress/support/canvasGraphAuthoring.ts': ['controlled', 'available'],
  'apps/web/cypress/support/canvasFirstAuthoring.ts': ['available'],
  'apps/web/cypress/support/dbtProjectLive.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/commandRun.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/inlineProject.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/projectImport.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/registeredSources.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/salesExecution.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/salesProject.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/salesTemplates.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/verifyWarehouse.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/inspection.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/mixedModelDraft.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/mixedModelSql.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/observedRun.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/orderPreview.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/project.ts': ['available'],
  'apps/web/cypress/support/dbtFileProjection/references.ts': ['available'],
  'apps/web/cypress/support/codeWorkbench/bootstrap.ts': ['controlled'],
  'apps/web/cypress/support/modelSqlAuthoring.ts': ['controlled'],
  'apps/web/cypress/support/modelSqlProjection.ts': ['controlled'],
  'apps/web/cypress/support/emptyModelDeletion.ts': MODEL_SESSION_CONSUMER,
  'apps/web/cypress/support/canvasFrameSampler.ts': ['controlled', 'available'],
  'apps/web/cypress/support/canvasDocumentFrames.ts': MODEL_SESSION_CONSUMER,
  'apps/web/cypress/support/apiAcknowledgement.ts': CAPABILITIES,
  'apps/web/cypress/support/e2eApiStub.ts': CAPABILITIES,
  'apps/web/cypress/support/firstModelSourceImport.ts': {
    controlledSpecs: [
      'apps/web/cypress/e2e/canvas/canvas-connection-provenance.cy.ts',
      'apps/web/cypress/e2e/canvas/canvas-model-session.cy.ts',
      'apps/web/cypress/e2e/shell/shell-layout-contract.cy.ts',
    ],
  },
  'apps/web/cypress/support/shellWorkbench/canvasSelectionLog.ts': {
    controlledSpecs: ['apps/web/cypress/e2e/shell/shell-layout-contract.cy.ts'],
  },
  'apps/web/cypress/support/shellWorkbench/documentTabs.ts': WORKBENCH_SLOTS,
  'apps/web/cypress/support/shellWorkbench/modelPanels.ts': WORKBENCH_SLOTS,
  'apps/web/cypress/support/startRunReceiptReplay.ts': ['available'],
  'apps/web/cypress/support/nativeKeyboard.ts': ['controlled', 'available'],
  'apps/web/cypress/support/shellWorkbench/browserEmulation.ts': ['controlled'],
  'apps/web/cypress/support/shellWorkbench/projectCodeReadback.ts': ['controlled'],
  'apps/web/cypress/support/shellWorkbench/accessibilityAssertions.ts': ['controlled'],
  'apps/web/cypress/support/shellWorkbench/viewportGeometry.ts': ['controlled'],
  'apps/web/cypress/support/shellWorkbench/dependencyDirection.ts': ['controlled'],
  'apps/web/cypress/support/screenComposition/focusProof.ts': SCREEN_COMPOSITION_CONSUMER,
  'apps/web/cypress/support/screenComposition/narrowProof.ts': SCREEN_COMPOSITION_CONSUMER,
  'apps/web/cypress/support/screenComposition/scenario.ts': SCREEN_COMPOSITION_CONSUMER,
  'apps/web/cypress/support/screenComposition/startupProof.ts': SCREEN_COMPOSITION_CONSUMER,
  'apps/web/cypress/support/workspaceSession.ts': CAPABILITIES,
  'apps/web/cypress/support/canvasDrafts/buildCanvasAuthoringDraft.ts': [
    'controlled',
    'available',
    'unavailable',
  ],
  'apps/web/cypress/support/canvasDrafts/columnMapping.ts': [
    'controlled',
    'available',
    'unavailable',
  ],
  'apps/web/cypress/support/canvasDrafts/dbt.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/support/canvasDrafts/generated.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/support/canvasDrafts/join.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/support/canvasDrafts/ordinary.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/support/canvasDrafts/performance.ts': [
    'controlled',
    'available',
    'unavailable',
  ],
  'apps/web/cypress/support/canvasDrafts/projection.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/support/canvasDrafts/scenario.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/support/canvasDrafts/union.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/support/canvasDrafts/warehouse.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/support/canvasDraftAuthoring.ts': ['controlled', 'available', 'unavailable'],
  'apps/web/cypress/support/startupReadiness.ts': ['controlled'],
  'apps/web/cypress/support/canvasReadyAuthoring.ts': ['controlled'],
  'apps/web/cypress/support/canvasComputedAppearance.ts': {
    controlledSpecs: ['apps/web/cypress/e2e/canvas/canvas-ready-node-authoring.cy.ts'],
  },
  'apps/web/cypress/support/resolvedToken.ts': {
    controlledSpecs: [
      'apps/web/cypress/e2e/canvas/canvas-withdrawn-input-publication.cy.ts',
      'apps/web/cypress/e2e/templates/templates-workbench.cy.ts',
    ],
  },
  'apps/web/cypress/support/relationalWorkbench/projectCodeBrowsing.ts': ['available'],
  'apps/web/cypress/support/relationalWorkbench/dbtProjectCodeBrowsing.ts': ['available'],
  'apps/web/cypress/support/relationalWorkbench/scenario.ts': ['controlled', 'available'],
  'apps/web/cypress/support/relationalWorkbench/operatorEditor.ts': ['controlled', 'available'],
  'apps/web/cypress/support/relationalWorkbench/navigation.ts': ['controlled', 'available'],
  'apps/web/cypress/support/relationalWorkbench/joinChain.ts': ['controlled', 'available'],
  'apps/web/cypress/support/relationalWorkbench/operationMenu.ts': ['controlled', 'available'],
  'apps/web/cypress/support/modelPersistence.ts': ['controlled', 'available'],
  'apps/web/cypress/support/relationalWorkbench/persistence.ts': ['controlled', 'available'],
  'apps/web/cypress/support/relationalWorkbench/columns.ts': ['controlled', 'available'],
  'apps/web/cypress/support/relationalWorkbench/cardOutputControls.ts': ['controlled'],
  'apps/web/cypress/support/relationalWorkbench/materializationDrawer.ts': ['controlled'],
  'apps/web/cypress/support/relationalWorkbench/sampleGridInteractions.ts': ['controlled'],
  'apps/web/cypress/support/relationalWorkbench/savedOutputs.ts': ['controlled', 'available'],
  'apps/web/cypress/support/relationalWorkbench/emptyOutputs.ts': ['controlled'],
  'apps/web/cypress/support/relationalWorkbench/fieldSelection.ts': ['controlled'],
  'apps/web/cypress/support/relationalWorkbench/modelOutputFixture.ts': ['controlled'],
  'apps/web/cypress/support/relationalWorkbench/modelPropertiesAssertions.ts': ['controlled'],
  'apps/web/cypress/support/relationalWorkbench/legacySourceRecovery.ts': ['controlled'],
  'apps/web/cypress/support/relationalWorkbench/geometry.ts': ['controlled', 'available'],
  'apps/web/cypress/support/relationalWorkbench/inspectorCodeLayout.ts': ['available'],
  'apps/web/cypress/support/relationalWorkbench/browserPointer.ts': ['controlled', 'available'],
  'apps/web/cypress/support/relationalWorkbench/nativeWorkbenchFieldDrag.ts': [
    'controlled',
    'available',
  ],
  'apps/web/cypress/support/relationalWorkbench/pointer.ts': ['controlled', 'available'],
  'apps/web/cypress/support/relationalWorkbench/pendingComposition.ts': ['controlled'],
  'apps/web/cypress/support/relationalWorkbench/formulaLineageJourney.ts': [
    'controlled',
    'available',
  ],
  'apps/web/cypress/support/relationalWorkbench/transformFormulaJourney.ts': ['available'],
  'apps/web/cypress/support/relationalWorkbench/transformChainJourney.ts': [
    'controlled',
    'available',
  ],
  'apps/web/cypress/support/relationalWorkbench/transformTreeJourney.ts': ['available'],
  'apps/web/cypress/support/relationalWorkbench/transformProjectionPersistence.ts': ['available'],
  'apps/web/cypress/support/semanticLive/fixture.ts': ['available'],
  'apps/web/cypress/support/semanticLive/unsupportedFixture.ts': ['available'],
  'apps/web/cypress/support/semanticLive/canonicalAssertions.ts': ['available'],
  'apps/web/cypress/support/semanticLive/execution.ts': ['available'],
  'apps/web/cypress/support/semanticLive/progressive.ts': ['available'],
  'apps/web/cypress/support/liveCanvasDraftAuthoring.ts': ['available', 'unavailable'],
  'apps/web/cypress/support/liveProjectAuthoring.ts': ['available'],
  'apps/web/cypress/support/postgresPublicationFlow.ts': ['available'],
  'apps/web/cypress/support/typedPostgresJoin.ts': ['available'],
  'apps/web/cypress/support/postgresPublicationInputs.ts': ['available'],
  'apps/web/cypress/support/liveWarehouseSourceImport.ts': ['available'],
  'apps/web/cypress/support/liveProtectedRuntime.ts': CAPABILITIES,
  'apps/web/cypress/support/liveProtectedRequest.ts': CAPABILITIES,
  'apps/web/cypress/e2e/canvas/liveRunEventRecovery.proof.ts': ['available'],
  'apps/web/cypress/e2e/canvas/canvasColumnLineageScenario.ts': ['available'],
  'apps/web/cypress/e2e/canvas/canvasColumnLineageControls.ts': ['available'],
  'apps/web/cypress/e2e/canvas/canvasColumnLineageRepair.proof.ts': ['available'],
  'apps/web/cypress/e2e/canvas/canvasNodeDataActions.proof.ts': ['available'],
};

export const EXECUTION_BOUNDARIES = [
  'apps/web/cypress.changed.ts',
  'apps/web/cypress.commands.ts',
  'apps/web/cypress.supportCapabilities.ts',
  'apps/web/cypress.catalog.ts',
  'apps/web/vitest.suites.ts',
  'apps/web/scripts/run-vitest-changed-suites.ts',
  '.github/workflows/test.yml',
  '.github/actions/setup-native-browser/action.yml',
  'scripts/run-selected-closure-live-proof.cjs',
  'scripts/run-selected-closure-cypress.cjs',
  'scripts/live-proof-process.cjs',
  'tools/ci/run-web-cypress-native.mjs',
  'tools/ci/native-cypress-proof-plan.mjs',
  'tools/ci/run-web-cypress-native.test.mjs',
  'apps/api/package.json',
  'apps/api/vitest.integration.config.ts',
  'apps/api/test/integration/sourceLivePreviewPostgres.proof.ts',
];

export const RETIRED_SPEC_CAPABILITIES: Readonly<Record<string, readonly WebCypressCapability[]>> =
  {
    'apps/web/cypress/e2e/canvas/canvas-node-data-actions.cy.ts': ['available'],
    'apps/web/cypress/e2e/canvas/canvas-selected-measures.cy.ts': ['controlled'],
    'apps/web/cypress/e2e/canvas/canvas-het1-object-file-dbt-live.cy.ts': ['available'],
    'apps/web/cypress/e2e/canvas/canvas-het2-rest-artifact-dbt-live.cy.ts': ['available'],
    'apps/web/cypress/support/het1PublicVertical.ts': ['available'],
    'apps/web/cypress/support/het1PublicRunProof.ts': ['available'],
    'apps/web/cypress/support/het1PublicFailureRecoveryProof.ts': ['available'],
    'apps/web/cypress/support/het2PublicVertical.ts': ['available'],
    'apps/web/cypress/fixtures/het1-object-file-orders.csv': ['available'],
    'apps/web/cypress/fixtures/het1-object-file-orders.manifest.json': ['available'],
    'apps/web/cypress/fixtures/het2-http-json-orders.jsonl': ['available'],
    'apps/web/cypress/fixtures/het2-http-json-orders.manifest.json': ['available'],
    'apps/web/cypress/fixtures/het2-fixture-cert.pem': ['available'],
    'apps/web/cypress/fixtures/het2-fixture-key.pem': ['available'],
  };

export const FIXTURE_CONTRACTS = [
  'apps/web/src/app/views/canvas/canvasDraftScenarioFixtures.test.ts',
  'apps/web/src/app/views/canvas/canvasDraftScenarioFixtures.architecture.test.ts',
];
