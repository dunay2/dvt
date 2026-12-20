import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import type {
  IPlanStoreReader,
  IStoredPlanArtifactStore,
  IStoredPlanRefReader,
} from '@dvt/artifacts';
import type { ExecutionPlan, IPlanner, IsoUtcString, PlanRef } from '@dvt/contracts';
import type {
  EngineRunRef,
  IPlanIntegrityValidator,
  IProviderAdapter,
  IRunEnrichmentService,
  IRunHealthService,
  IRunMaintenanceService,
  IStartRunIntentQueryStore,
  IWorkflowEngine,
} from '@dvt/engine';
import type { IRunExecutionContextBindingPolicy } from '@dvt/engine';

import type { IAuthenticator } from '../application/ports/auth.js';
import type { ICanvasAuthoringAuthorityStore } from '../application/ports/canvasAuthoringAuthority.js';
import type { ICanvasExperimentStore } from '../application/ports/canvasPostgresExperiment.js';
import type { ICanvasPostgresPlanStore } from '../application/ports/canvasPostgresPlanStore.js';
import type { IStartRunTargetAdapterRegistry } from '../application/ports/IStartRunTargetAdapterRegistry.js';
import type { LocalDataCaptureRuntime } from '../application/ports/localDataAcquisition.js';
import type { IRunExecutionContextInheritanceWriter } from '../application/ports/runExecutionContextInheritanceWriter.js';
import type { IRunExecutionContextReferenceReader } from '../application/ports/runExecutionContextReferenceReader.js';
import type { IStartRunLatencyTelemetry } from '../application/ports/StartRunSlaTelemetry.js';
import type { IStartRunUseCase } from '../application/ports/startRunUseCasePort.js';
import type { IWarehouseConnectionCatalog } from '../application/ports/warehouseSourceImport.js';
import type { IWorkspaceContextQuery } from '../application/ports/workspaceContext.js';
import type { IWorkspaceGraphDraftStore } from '../application/ports/workspaceGraphDraft.js';
import type { AuthorizeCommandScopeService } from '../application/services/authorizeCommandScopeService.js';
import type { AuthorizeWorkspaceGraphDraftCapabilityService } from '../application/services/authorizeWorkspaceGraphDraftCapabilityService.js';
import type { CanvasAuthoringAuthorityPolicy } from '../application/services/canvasAuthoringAuthorityPolicy.js';
import type { CreateProjectEnvironmentUseCase } from '../application/services/createProjectEnvironmentUseCase.js';
import type { CreateProjectUseCase } from '../application/services/createProjectUseCase.js';
import type { EntityModelService } from '../application/services/entityModelService.js';
import type { GetWorkspaceGraphDraftUseCase } from '../application/services/getWorkspaceGraphDraftUseCase.js';
import type { ListProjectsUseCase } from '../application/services/listProjectsUseCase.js';
import type { ListWorkspacePluginsUseCase } from '../application/services/listWorkspacePluginsUseCase.js';
import type { ProjectGitHubConfiguration } from '../application/services/ProjectGitHubConfiguration.js';
import type { SaveWorkspaceGraphDraftUseCase } from '../application/services/saveWorkspaceGraphDraftUseCase.js';
import type { StartRunRequestBinding } from '../application/services/startRunRequestBinding.js';
import type { StoredPlanExecutabilityValidator } from '../application/services/StoredPlanExecutabilityValidator.js';
import type { UpdateProjectDescriptionUseCase } from '../application/services/updateProjectDescriptionUseCase.js';

import type { DbtProjectImportRuntime } from './dbtProjectImport/buildDbtProjectImportRuntime.js';
import type { DbtProjectRootRelocationRuntime } from './dbtProjectRootRelocation/buildDbtProjectRootRelocationRuntime.js';
import type { ContentAddressedArtifactRuntime } from './protectedRuntime/buildProtectedRuntimeStorage.js';
import type { StateStoreRoleBindings } from './stateStoreRoles.js';

export interface ProtectedRuntimeModule {
  localData?: LocalDataCaptureRuntime;
  startRunUseCase: IStartRunUseCase;
  startRunRequestBinding?: StartRunRequestBinding;
  startRunTelemetry: IStartRunLatencyTelemetry;
  authenticator: IAuthenticator;
  authorizer: AuthorizeCommandScopeService;
  workspaceContextQuery: IWorkspaceContextQuery;
  listProjectsUseCase: ListProjectsUseCase;
  createProjectUseCase: CreateProjectUseCase;
  createProjectEnvironmentUseCase: CreateProjectEnvironmentUseCase;
  projectGitHub: Pick<ProjectGitHubConfiguration, 'state' | 'repositories' | 'bind'>;
  updateProjectDescriptionUseCase: UpdateProjectDescriptionUseCase;
  listWorkspacePluginsUseCase: ListWorkspacePluginsUseCase;
  engine: IWorkflowEngine;
  planIntegrityValidator: IPlanIntegrityValidator;
  runEnrichmentService: IRunEnrichmentService;
  runHealthService: IRunHealthService;
  runMaintenanceService: Pick<IRunMaintenanceService, 'reconcileStartRunIntent'>;
  adapters: Map<EngineRunRef['provider'], IProviderAdapter>;
  startRunTargetAdapterRegistry: IStartRunTargetAdapterRegistry;
  stateStore: StateStoreRoleBindings;
  startRunIntentStore: IStartRunIntentQueryStore;
  planner: IPlanner;
  planCompilePlanner: IPlanner;
  planStore: IStoredPlanArtifactStore & IStoredPlanRefReader & IPlanStoreReader;
  runExecutionContextReferenceReader: IRunExecutionContextReferenceReader;
  runExecutionContextInheritanceWriter: IRunExecutionContextInheritanceWriter;
  systemClock: { nowIsoUtc(): IsoUtcString };
  runExecutionContextBindingPolicy: IRunExecutionContextBindingPolicy;
  planValidator: StoredPlanExecutabilityValidator;
  executablePlanResolver: {
    fetch(input: {
      tenantId: string;
      projectId: string;
      environmentId: string;
      planRef: PlanRef;
    }): Promise<ExecutionPlan>;
  };
  workspaceGraphDraftStore: IWorkspaceGraphDraftStore;
  canvasAuthoringAuthorityStore: ICanvasAuthoringAuthorityStore;
  canvasAuthoringAuthorityPolicy: CanvasAuthoringAuthorityPolicy;
  dbtProjectImport: DbtProjectImportRuntime;
  dbtProjectRootRelocation: DbtProjectRootRelocationRuntime;
  workspaceFilesRoot: string;
  contentAddressedArtifactRuntime: ContentAddressedArtifactRuntime | undefined;
  warehouseConnectionCatalog: IWarehouseConnectionCatalog;
  postgresCredentialResolver: IPostgresCredentialBindingResolver;
  workspaceGraphDraftCapabilityService: AuthorizeWorkspaceGraphDraftCapabilityService;
  entityModel: EntityModelService;
  canvasPostgresPlans: ICanvasPostgresPlanStore;
  canvasPostgresExperiments: ICanvasExperimentStore;
  getWorkspaceGraphDraftUseCase: GetWorkspaceGraphDraftUseCase;
  saveWorkspaceGraphDraftUseCase: SaveWorkspaceGraphDraftUseCase;
  migrate: () => Promise<void>;
  close: () => Promise<void>;
}
