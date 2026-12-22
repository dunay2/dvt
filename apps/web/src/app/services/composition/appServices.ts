/** Owned concern: assemble web application ports at the composition root. */
import type { CapabilitiesPort } from '../../ports/capabilities';
import type { ICanvasTransformDataSampleQueryPort } from '../../ports/canvasDataSample';
import type { ICanvasTransformSqlQueryPort } from '../../ports/canvasTransformSql';
import type { ICanvasModelSqlQueryPort } from '../../ports/canvasModelSql';
import type { IWorksheetCanvasModelQueryPort } from '../../ports/worksheetCanvasModel';
import { createWorksheetCanvasModelQuery } from '../canvas/worksheetCanvasModel.api';
import type { ISqlWorksheetPort } from '../../ports/sqlWorksheet';
import type { EntityModelPort } from '../../ports/entities';
import { createEntityModelPort } from '../workspace/entities.api';
import type { ILocalDataPort } from '../../ports/localData';
import { createApiLocalDataPort } from '../workspace/localData.api';
import { createApiSqlWorksheetPort } from '../sql/sqlWorksheet.api';
import { createApiCanvasModelSqlQueryPort } from '../canvas/canvasModelSql.api';
import { createApiCanvasTransformSqlQueryPort } from '../canvas/canvasTransformSql.api';
import type { ICostAttributionSummaryPort } from '../../ports/cost';
import type { IGraphDbtWorkspaceArtifactPublicationCommandPort } from '../../ports/graphDbtWorkspaceArtifactPublication';
import type { IGraphDbtModelCompilationQueryPort } from '../../ports/graphDbtModelCompilation';
import type { FrontendOperabilitySink } from '../../ports/frontendOperability';
import type { IPlansPort } from '../../ports/plans';
import type { IRunsPort } from '../../ports/runs';
import type { SessionContextPort } from '../../ports/sessionContext';
import type { ShellFeedbackPort } from '../../ports/shellFeedback';
import type { WorkspaceScopeSelectionPort } from '../../ports/workspaceScopeSelection';
import type {
  IWarehouseSourceImportPort,
  IWarehouseSourceDataSampleQueryPort,
  IWorkspaceAdminReadPort,
  IWorkspaceDiffQueryPort,
  IFlowViewRemovalCommandPort,
  IWorkspaceFileContentCommandPort,
  IWorkspaceFileHistoryQueryPort,
  IWorkspaceFileVersionCommandPort,
  IWorkspaceFilesQueryPort,
  IWorkspaceFileDirectoryQueryPort,
  IWorkspaceGraphSnapshotQueryPort,
  IWorkspacePluginCatalogQueryPort,
} from '../../ports/workspace';
import type { IWorkspaceGraphDraftAuthoringPort } from '../../ports/workspaceGraphDraftAuthoring';
import type { IDbtAnalysisQueryPort } from '../../ports/dbtAnalysis';
import type { IDbtProjectGraphQueryPort } from '../../ports/dbtProjectGraph';
import type { IDbtSelectedModelAnalysisQueryPort } from '../../ports/dbtSelectedModelAnalysis';
import type { IDbtProjectImportPort } from '../../ports/dbtProjectImport';
import type { IWorksheetDbtModelCommand } from '../../ports/worksheetDbtModel';
import { createWorksheetDbtModelCommand } from '../dbtProject/worksheetDbtModel.api';
import type { IDbtYamlDescriptionEditPort } from '../../ports/dbtYamlDescriptionEdit';
import { createApiClient, type ApiClient } from '../api/createApiClient';
import { createCapabilitiesPort } from '../capabilities/capabilitiesPort';
import { createApiCostAttributionSummaryPort } from '../cost/costService.api';
import { createShellFeedbackChannel } from '../feedback/shellFeedbackPort';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { createConsoleFrontendOperabilitySink } from '../operability/consoleFrontendOperabilitySink';
import {
  createFrontendOperabilityTransitionRecorder,
  type FrontendOperabilityTransitionRecorder,
} from '../operability/frontendOperabilityRecorder';
import { createPlansService } from '../plans/plansService';
import { createRunsService } from '../runs/runsService';
import { createSessionContextPort } from '../session/sessionContextPort';
import { createWorkspaceScopeSelectionPort } from '../session/workspaceScopeSelectionPort';
import { createApiWorkspaceGraphDraftAuthoringPort } from '../workspace/workspaceGraphDraftAuthoring.api';
import { createApiDbtAnalysisQueryPort } from '../dbtProject/dbtAnalysis.api';
import { createApiDbtProjectGraphQueryPort } from '../dbtProject/dbtProjectGraph.api';
import { createApiDbtSelectedModelAnalysisQueryPort } from '../dbtProject/dbtSelectedModelAnalysis.api';
import { createApiDbtProjectImportPort } from '../dbtProject/dbtProjectImport.api';
import { createApiDbtYamlDescriptionEditPort } from '../dbtProject/dbtYamlDescriptionEdit.api';
import { createApiGraphDbtWorkspaceArtifactPublicationCommandPort } from '../dbtProject/graphDbtWorkspaceArtifactPublication.api';
import { createApiGraphDbtModelCompilationQueryPort } from '../dbtProject/graphDbtModelCompilation.api';
import { createWorkspacePorts } from '../workspace/workspacePorts';
import { createApiCanvasTransformDataSampleQueryPort } from '../canvas/canvasTransformDataSample.api';

export interface AppServices {
  readonly apiClient: ApiClient;
  readonly workspaceGraphSnapshotQuery: IWorkspaceGraphSnapshotQueryPort;
  readonly workspaceFilesQuery: IWorkspaceFilesQueryPort;
  readonly workspaceFileDirectoryQuery: IWorkspaceFileDirectoryQueryPort;
  readonly workspaceFileHistoryQuery: IWorkspaceFileHistoryQueryPort;
  readonly workspaceFileVersionCommand: IWorkspaceFileVersionCommandPort;
  readonly workspaceDiffQuery: IWorkspaceDiffQueryPort;
  readonly workspacePluginCatalogQuery: IWorkspacePluginCatalogQueryPort;
  readonly workspaceAdminRead: IWorkspaceAdminReadPort;
  readonly warehouseSourceImport: IWarehouseSourceImportPort;
  readonly warehouseSourceDataSampleQuery: IWarehouseSourceDataSampleQueryPort;
  readonly canvasTransformDataSampleQuery: ICanvasTransformDataSampleQueryPort;
  readonly canvasTransformSqlQuery: ICanvasTransformSqlQueryPort;
  readonly canvasModelSqlQuery: ICanvasModelSqlQueryPort;
  readonly worksheetCanvasModelQuery: IWorksheetCanvasModelQueryPort;
  readonly sqlWorksheet: ISqlWorksheetPort;
  readonly entities: EntityModelPort;
  readonly localData: ILocalDataPort;
  readonly flowViewRemovalCommand: IFlowViewRemovalCommandPort;
  readonly workspaceFileContentCommand: IWorkspaceFileContentCommandPort;
  readonly graphDbtWorkspaceArtifactPublicationCommand: IGraphDbtWorkspaceArtifactPublicationCommandPort;
  readonly graphDbtModelCompilationQuery: IGraphDbtModelCompilationQueryPort;
  readonly workspaceGraphDraftAuthoringPort: IWorkspaceGraphDraftAuthoringPort;
  readonly dbtAnalysisQueryPort: IDbtAnalysisQueryPort;
  readonly dbtProjectGraphQueryPort: IDbtProjectGraphQueryPort;
  readonly dbtSelectedModelAnalysisQueryPort: IDbtSelectedModelAnalysisQueryPort;
  readonly dbtProjectImportPort: IDbtProjectImportPort;
  readonly worksheetDbtModelCommand: IWorksheetDbtModelCommand;
  readonly dbtYamlDescriptionEditPort: IDbtYamlDescriptionEditPort;
  readonly runsService: IRunsPort;
  readonly plansService: IPlansPort;
  readonly costAttributionSummaryPort: ICostAttributionSummaryPort;
  readonly capabilitiesPort: CapabilitiesPort;
  readonly sessionContext: SessionContextPort;
  readonly workspaceScopeSelection: WorkspaceScopeSelectionPort;
  readonly shellFeedback: ShellFeedbackPort;
  readonly shellFeedbackHistory: ReturnType<typeof createShellFeedbackChannel>['history'];
  readonly frontendOperabilityTransitionRecorder: FrontendOperabilityTransitionRecorder;
}

export interface AppServicesOverrides {
  readonly apiClient?: ApiClient;
  readonly workspaceGraphSnapshotQuery?: IWorkspaceGraphSnapshotQueryPort;
  readonly workspaceFilesQuery?: IWorkspaceFilesQueryPort;
  readonly workspaceFileDirectoryQuery?: IWorkspaceFileDirectoryQueryPort;
  readonly workspaceFileHistoryQuery?: IWorkspaceFileHistoryQueryPort;
  readonly workspaceFileVersionCommand?: IWorkspaceFileVersionCommandPort;
  readonly workspaceDiffQuery?: IWorkspaceDiffQueryPort;
  readonly workspacePluginCatalogQuery?: IWorkspacePluginCatalogQueryPort;
  readonly workspaceAdminRead?: IWorkspaceAdminReadPort;
  readonly warehouseSourceImport?: IWarehouseSourceImportPort;
  readonly warehouseSourceDataSampleQuery?: IWarehouseSourceDataSampleQueryPort;
  readonly canvasTransformDataSampleQuery?: ICanvasTransformDataSampleQueryPort;
  readonly canvasTransformSqlQuery?: ICanvasTransformSqlQueryPort;
  readonly canvasModelSqlQuery?: ICanvasModelSqlQueryPort;
  readonly worksheetCanvasModelQuery?: IWorksheetCanvasModelQueryPort;
  readonly sqlWorksheet?: ISqlWorksheetPort;
  readonly entities?: EntityModelPort;
  readonly localData?: ILocalDataPort;
  readonly flowViewRemovalCommand?: IFlowViewRemovalCommandPort;
  readonly workspaceFileContentCommand?: IWorkspaceFileContentCommandPort;
  readonly graphDbtWorkspaceArtifactPublicationCommand?: IGraphDbtWorkspaceArtifactPublicationCommandPort;
  readonly graphDbtModelCompilationQuery?: IGraphDbtModelCompilationQueryPort;
  readonly workspaceGraphDraftAuthoringPort?: IWorkspaceGraphDraftAuthoringPort;
  readonly dbtAnalysisQueryPort?: IDbtAnalysisQueryPort;
  readonly dbtProjectGraphQueryPort?: IDbtProjectGraphQueryPort;
  readonly dbtSelectedModelAnalysisQueryPort?: IDbtSelectedModelAnalysisQueryPort;
  readonly dbtProjectImportPort?: IDbtProjectImportPort;
  readonly worksheetDbtModelCommand?: IWorksheetDbtModelCommand;
  readonly dbtYamlDescriptionEditPort?: IDbtYamlDescriptionEditPort;
  readonly runsService?: IRunsPort;
  readonly plansService?: IPlansPort;
  readonly costAttributionSummaryPort?: ICostAttributionSummaryPort;
  readonly capabilitiesPort?: CapabilitiesPort;
  readonly sessionContext?: SessionContextPort;
  readonly workspaceScopeSelection?: WorkspaceScopeSelectionPort;
  readonly shellFeedback?: ShellFeedbackPort;
  readonly frontendOperabilitySink?: FrontendOperabilitySink;
}

/** Only the local-data adapter can opt in to the loopback Linux API during development. */
export function resolveLocalDataApiClient(api: ApiClient): ApiClient {
  if (!import.meta.env.DEV || import.meta.env.VITE_DEV_LOCAL_DATA_DOCKER !== 'true') return api;
  if (!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/u.test(api.baseUrl)) return api;
  return createApiClient('http://127.0.0.1:3102');
}

function buildCanvasSqlPorts(
  overrides: AppServicesOverrides,
  apiClient: ApiClient,
  frontendOperabilitySink: FrontendOperabilitySink
) {
  return {
    canvasTransformDataSampleQuery:
      overrides.canvasTransformDataSampleQuery ??
      createApiCanvasTransformDataSampleQueryPort(apiClient, frontendOperabilitySink),
    canvasTransformSqlQuery:
      overrides.canvasTransformSqlQuery ??
      createApiCanvasTransformSqlQueryPort(apiClient, frontendOperabilitySink),
    canvasModelSqlQuery:
      overrides.canvasModelSqlQuery ??
      createApiCanvasModelSqlQueryPort(apiClient, frontendOperabilitySink),
    worksheetCanvasModelQuery:
      overrides.worksheetCanvasModelQuery ?? createWorksheetCanvasModelQuery(apiClient),
    sqlWorksheet: overrides.sqlWorksheet ?? createApiSqlWorksheetPort(apiClient),
    localData:
      overrides.localData ??
      createApiLocalDataPort(overrides.apiClient ?? resolveLocalDataApiClient(apiClient)),
  };
}

function buildDbtFilePorts(overrides: AppServicesOverrides, apiClient: ApiClient) {
  return {
    dbtAnalysisQueryPort:
      overrides.dbtAnalysisQueryPort ?? createApiDbtAnalysisQueryPort(apiClient),
    dbtProjectGraphQueryPort:
      overrides.dbtProjectGraphQueryPort ?? createApiDbtProjectGraphQueryPort(apiClient),
    dbtSelectedModelAnalysisQueryPort:
      overrides.dbtSelectedModelAnalysisQueryPort ??
      createApiDbtSelectedModelAnalysisQueryPort(apiClient),
    dbtProjectImportPort:
      overrides.dbtProjectImportPort ?? createApiDbtProjectImportPort(apiClient),
    worksheetDbtModelCommand:
      overrides.worksheetDbtModelCommand ?? createWorksheetDbtModelCommand(apiClient),
    dbtYamlDescriptionEditPort:
      overrides.dbtYamlDescriptionEditPort ?? createApiDbtYamlDescriptionEditPort(apiClient),
  };
}

export function buildAppServices(overrides: AppServicesOverrides = {}): AppServices {
  const apiClient = overrides.apiClient ?? createApiClient();
  const frontendOperabilitySink =
    overrides.frontendOperabilitySink ?? createConsoleFrontendOperabilitySink();
  const frontendOperabilityTransitionRecorder =
    createFrontendOperabilityTransitionRecorder(frontendOperabilitySink);
  const sessionContext = overrides.sessionContext ?? createSessionContextPort();
  const feedbackChannel = createShellFeedbackChannel(sessionContext, overrides.shellFeedback, {
    current: () => useAuthorizationStore.getState().principalId,
    subscribe: useAuthorizationStore.subscribe,
  });
  const workspaceScopeSelection =
    overrides.workspaceScopeSelection ?? createWorkspaceScopeSelectionPort();
  const workspacePorts = createWorkspacePorts(apiClient, frontendOperabilitySink);

  return {
    apiClient,
    workspaceGraphSnapshotQuery:
      overrides.workspaceGraphSnapshotQuery ?? workspacePorts.workspaceGraphSnapshotQuery,
    workspaceFilesQuery: overrides.workspaceFilesQuery ?? workspacePorts.workspaceFilesQuery,
    workspaceFileDirectoryQuery:
      overrides.workspaceFileDirectoryQuery ?? workspacePorts.workspaceFileDirectoryQuery,
    workspaceFileHistoryQuery:
      overrides.workspaceFileHistoryQuery ?? workspacePorts.workspaceFileHistoryQuery,
    workspaceFileVersionCommand:
      overrides.workspaceFileVersionCommand ?? workspacePorts.workspaceFileVersionCommand,
    workspaceDiffQuery: overrides.workspaceDiffQuery ?? workspacePorts.workspaceDiffQuery,
    workspacePluginCatalogQuery:
      overrides.workspacePluginCatalogQuery ?? workspacePorts.workspacePluginCatalogQuery,
    workspaceAdminRead: overrides.workspaceAdminRead ?? workspacePorts.workspaceAdminRead,
    warehouseSourceImport: overrides.warehouseSourceImport ?? workspacePorts.warehouseSourceImport,
    warehouseSourceDataSampleQuery:
      overrides.warehouseSourceDataSampleQuery ?? workspacePorts.warehouseSourceDataSampleQuery,
    entities: overrides.entities ?? createEntityModelPort(apiClient),
    ...buildCanvasSqlPorts(overrides, apiClient, frontendOperabilitySink),
    flowViewRemovalCommand:
      overrides.flowViewRemovalCommand ?? workspacePorts.flowViewRemovalCommand,
    workspaceFileContentCommand:
      overrides.workspaceFileContentCommand ?? workspacePorts.workspaceFileContentCommand,
    graphDbtWorkspaceArtifactPublicationCommand:
      overrides.graphDbtWorkspaceArtifactPublicationCommand ??
      createApiGraphDbtWorkspaceArtifactPublicationCommandPort(apiClient),
    graphDbtModelCompilationQuery:
      overrides.graphDbtModelCompilationQuery ??
      createApiGraphDbtModelCompilationQueryPort(apiClient),
    workspaceGraphDraftAuthoringPort:
      overrides.workspaceGraphDraftAuthoringPort ??
      createApiWorkspaceGraphDraftAuthoringPort(apiClient),
    ...buildDbtFilePorts(overrides, apiClient),
    runsService: overrides.runsService ?? createRunsService(apiClient, { sessionContext }),
    plansService: overrides.plansService ?? createPlansService(apiClient),
    costAttributionSummaryPort:
      overrides.costAttributionSummaryPort ?? createApiCostAttributionSummaryPort(apiClient),
    capabilitiesPort: overrides.capabilitiesPort ?? createCapabilitiesPort(apiClient),
    sessionContext,
    workspaceScopeSelection,
    shellFeedback: feedbackChannel.feedback,
    shellFeedbackHistory: feedbackChannel.history,
    frontendOperabilityTransitionRecorder,
  };
}
