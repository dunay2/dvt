/**
 * Owned concern: assemble the protected runtime component for `apps/api`.
 * This module is the only composition root that binds planner, validator,
 * adapters, stores, auth, and runtime services into one `ProtectedRuntimeModule`.
 */
import { randomUUID } from 'node:crypto';

import type { IObservability } from '@dvt/observability';
import type { FastifyInstance } from 'fastify';
import type { Logger } from 'pino';

import { EntityModelService } from '../application/services/entityModelService.js';
import { ProjectGitHubConfiguration } from '../application/services/ProjectGitHubConfiguration.js';
import { StartRunRequestBinding } from '../application/services/startRunRequestBinding.js';
import { getPgPool } from '../db/pool.js';
import { MAX_BATCH_ROWS } from '../domain/localDataBatch.js';
import { ArtifactBackedRunExecutionContextInheritanceWriter } from '../infrastructure/dbt/ArtifactBackedRunExecutionContextInheritanceWriter.js';
import { ArtifactBackedRunExecutionContextReferenceReader } from '../infrastructure/dbt/ArtifactBackedRunExecutionContextReferenceReader.js';
import { ConfiguredDbtExecutionConnectionBindingVerifier } from '../infrastructure/dbt/ConfiguredDbtExecutionConnectionBindingVerifier.js';
import { ConfiguredDbtExecutionTargetResolver } from '../infrastructure/dbt/ConfiguredDbtExecutionTargetResolver.js';
import { DbtCliProjectAnalyzer } from '../infrastructure/dbt/DbtCliProjectAnalyzer.js';
import { LocalDbtProjectImportInspector } from '../infrastructure/dbt/LocalDbtProjectImportInspector.js';
import { PostgresDbtProjectImportProcessStore } from '../infrastructure/dbt/PostgresDbtProjectImportProcessStore.js';
import { validateDuckDbLocalDataRoots } from '../infrastructure/duckdb/duckDbLocalDataPaths.js';
import { DuckDbLocalDataRuntime } from '../infrastructure/duckdb/DuckDbLocalDataRuntime.js';
import { PostgresCanvasExperimentStore } from '../infrastructure/postgres/experiment/PostgresCanvasExperimentStore.js';
import { PostgresCanvasPlanStore } from '../infrastructure/postgres/PostgresCanvasPlanStore.js';
import { PostgresCanvasTransformDataSampleProbe } from '../infrastructure/postgres/PostgresCanvasTransformDataSampleProbe.js';
import { PostgresDbtModelOutputTypes } from '../infrastructure/postgres/PostgresDbtModelOutputTypes.js';
import { PostgresEntityModelStore } from '../infrastructure/postgres/PostgresEntityModelStore.js';
import { GitHubAppCatalog } from '../infrastructure/projectGitHub/GitHubAppCatalog.js';
import { readGitHubAppCredentials } from '../infrastructure/projectGitHub/githubAppCredentials.js';
import { PostgresProjectGitHubBindingStore } from '../infrastructure/projectGitHub/PostgresProjectGitHubBindingStore.js';
import { PostgresStartRunRequestIdentityStore } from '../infrastructure/startRun/PostgresStartRunRequestIdentityStore.js';
import type { Env } from '../plugins/env.js';

import { buildCanvasAuthoringAuthorityRuntime } from './canvasAuthoringAuthority/buildCanvasAuthoringAuthorityRuntime.js';
import { buildDbtPackageInstaller } from './dbtProjectImport/buildDbtPackageInstaller.js';
import { buildDbtProjectImportRuntime } from './dbtProjectImport/buildDbtProjectImportRuntime.js';
import { buildDbtProjectRootRelocationRuntime } from './dbtProjectRootRelocation/buildDbtProjectRootRelocationRuntime.js';
import { buildLocalDataCaptureRuntime } from './localData/buildLocalDataCaptureRuntime.js';
import { buildProtectedAdmissionRuntime } from './protectedRuntime/buildProtectedAdmissionRuntime.js';
import { buildProtectedExecutionCapacityPort } from './protectedRuntime/buildProtectedExecutionCapacityPort.js';
import { buildProtectedExecutionRuntime } from './protectedRuntime/buildProtectedExecutionRuntime.js';
import { buildProtectedRuntimeStorage } from './protectedRuntime/buildProtectedRuntimeStorage.js';
import { buildProtectedSecurityRuntime } from './protectedRuntime/buildProtectedSecurityRuntime.js';
import { buildProtectedStartRunRuntime } from './startRun/buildProtectedStartRunRuntime.js';
import type { ProtectedRuntimeModule } from './types.js';
import { buildWorkspaceGraphDraftRuntime } from './workspaceGraphDraft/buildWorkspaceGraphDraftRuntime.js';

const MINIMUM_DBT_PROJECT_IMPORT_OPERATION_LEASE_MS = 300_000;

async function closeAllClosers(closers: Array<() => Promise<void>>): Promise<void> {
  const results = await Promise.allSettled(closers.map((closer) => closer()));
  const errors = results.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []));
  if (errors.length > 0) {
    throw new AggregateError(errors, 'Failed to close protected runtime cleanly');
  }
}

function requireDatabaseUrl(env: Env): string {
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required when OIDC-protected runtime routes are enabled');
  }
  return env.DATABASE_URL;
}

export async function buildProtectedRuntimeModule(
  app: FastifyInstance,
  env: Env,
  observability: IObservability
): Promise<ProtectedRuntimeModule> {
  const databaseUrl = requireDatabaseUrl(env);
  await validateDuckDbLocalDataRoots(env.localData);
  const pool = getPgPool(databaseUrl);
  const appLogger = app.log as unknown as Logger;

  const adapterMod = await import('@dvt/adapter-postgres');
  const {
    migratePostgresRuntimeStores,
    PostgresBackpressureSnapshotReader,
    PostgresPlanStore,
    PostgresStateStoreAdapter,
    PostgresStartRunIntentStore,
  } = adapterMod;
  const { SnapshotProjector } = await import('@dvt/engine/runtime');
  const storageRuntime = buildProtectedRuntimeStorage({
    PostgresPlanStore,
    PostgresStateStoreAdapter,
    PostgresStartRunIntentStore,
    SnapshotProjector,
    databaseUrl,
    env,
    pool,
  });
  const admissionRuntime = buildProtectedAdmissionRuntime({
    PostgresBackpressureSnapshotReader,
    env,
    observability,
    pool,
  });
  const startRunRequestStore = new PostgresStartRunRequestIdentityStore(pool, env.DVT_PG_SCHEMA);
  const executionRuntime = await buildProtectedExecutionRuntime({
    appLogger,
    env,
    observability,
    storageRuntime,
  });
  const securityRuntime = buildProtectedSecurityRuntime({
    appLogger,
    env,
    pool,
  });
  const githubBindings = new PostgresProjectGitHubBindingStore(pool, env.DVT_PG_SCHEMA);
  const projectGitHub = new ProjectGitHubConfiguration(
    githubBindings,
    new GitHubAppCatalog(readGitHubAppCredentials(env)),
    securityRuntime.listProjectsUseCase,
    securityRuntime.accessDecisionService
  );
  const canvasPostgresExperiments = new PostgresCanvasExperimentStore(pool, env.DVT_PG_SCHEMA);
  const canvasPostgresPlans = new PostgresCanvasPlanStore(pool, env.DVT_PG_SCHEMA);
  const entities = new PostgresEntityModelStore(pool, env.DVT_PG_SCHEMA);
  const workspaceGraphDraftRuntime = buildWorkspaceGraphDraftRuntime({
    appLogger,
    commandAuthorizer: securityRuntime.commandAuthorizer,
    env,
    pool,
    workspaceFilesRoot: storageRuntime.workspaceFilesRoot,
    warehouseConnectionCatalog: storageRuntime.warehouseConnectionCatalog,
    buildCanvasAuthoringAuthorityRuntime: ({ workspaceGraphDraftStore }) =>
      buildCanvasAuthoringAuthorityRuntime({
        pool,
        schema: env.DVT_PG_SCHEMA,
        workspaceGraphDraftStore,
        queryTimeoutMs: env.DVT_PG_QUERY_TIMEOUT_MS,
      }),
  });
  const canvasAuthoringAuthorityRuntime =
    workspaceGraphDraftRuntime.canvasAuthoringAuthorityRuntime;
  const dbtProjectAnalyzer = new DbtCliProjectAnalyzer({
    workspaceFilesRoot: storageRuntime.workspaceFilesRoot,
    ...(env.DVT_DBT_ANALYZER_PROFILES_DIR === undefined
      ? {}
      : { profilesDirectory: env.DVT_DBT_ANALYZER_PROFILES_DIR }),
    dbtExecutable: env.DVT_DBT_ANALYZER_BIN,
    ...(env.DVT_DBT_ANALYZER_CACHE_DIR !== undefined &&
    env.DVT_DBT_ANALYZER_RUNTIME_SHA256 !== undefined
      ? {
          compiledCache: {
            directory: env.DVT_DBT_ANALYZER_CACHE_DIR,
            runtimeSha256: env.DVT_DBT_ANALYZER_RUNTIME_SHA256,
          },
        }
      : {}),
    timeoutMs: env.DVT_DBT_ANALYZER_TIMEOUT_MS,
    maxOutputBytes: env.DVT_DBT_ANALYZER_MAX_OUTPUT_BYTES,
    onAnalysis: (measurement) =>
      appLogger.info({ eventType: 'dbt.analysis', ...measurement }, 'dbt analysis completed'),
  });
  const dbtProjectImportProcessStore = new PostgresDbtProjectImportProcessStore({
    pool,
    schema: env.DVT_PG_SCHEMA,
    queryTimeoutMs: env.DVT_PG_QUERY_TIMEOUT_MS,
  });
  const dbtExecutionTargetResolver = new ConfiguredDbtExecutionTargetResolver({
    enabled: env.DVT_TEMPORAL_DBT_ENABLED,
    provider: 'temporal',
    ...(env.DVT_DBT_EXECUTION_ADAPTER === undefined
      ? {}
      : { adapter: env.DVT_DBT_EXECUTION_ADAPTER }),
    ...(env.DVT_DBT_EXECUTION_TARGET_NAME === undefined
      ? {}
      : { targetName: env.DVT_DBT_EXECUTION_TARGET_NAME }),
    ...(env.DVT_DBT_EXECUTION_CONNECTION_ID === undefined
      ? {}
      : { connectionId: env.DVT_DBT_EXECUTION_CONNECTION_ID }),
    ...(env.DVT_DBT_EXECUTION_CREDENTIAL_REF === undefined
      ? {}
      : { credentialRef: env.DVT_DBT_EXECUTION_CREDENTIAL_REF }),
  });
  const dbtExecutionConnectionBindingVerifier = new ConfiguredDbtExecutionConnectionBindingVerifier(
    {
      environment: process.env,
      postgresCredentialResolver: storageRuntime.postgresCredentialResolver,
    }
  );
  const dbtProjectImport = buildDbtProjectImportRuntime({
    installPackages: buildDbtPackageInstaller(env, storageRuntime.workspaceFilesRoot),
    dataSampleProbe: new PostgresCanvasTransformDataSampleProbe({
      credentialResolver: storageRuntime.postgresCredentialResolver,
      now: () => new Date(),
    }),
    modelOutputTypes: new PostgresDbtModelOutputTypes(storageRuntime.postgresCredentialResolver),
    authorizer: securityRuntime.commandAuthorizer,
    analyzer: dbtProjectAnalyzer,
    sourceRevisionReader: dbtProjectAnalyzer,
    executionConnectionBindingVerifier: dbtExecutionConnectionBindingVerifier,
    executionTargetResolver: dbtExecutionTargetResolver,
    inspector: new LocalDbtProjectImportInspector({
      workspaceFilesRoot: storageRuntime.workspaceFilesRoot,
    }),
    processStore: dbtProjectImportProcessStore,
    authorityPolicy: canvasAuthoringAuthorityRuntime.canvasAuthoringAuthorityPolicy,
    warehouseConnectionCatalog: storageRuntime.warehouseConnectionCatalog,
    now: () => new Date(),
    createLeaseToken: randomUUID,
    operationLeaseMs: Math.max(
      MINIMUM_DBT_PROJECT_IMPORT_OPERATION_LEASE_MS,
      env.DVT_DBT_ANALYZER_TIMEOUT_MS + 60_000
    ),
  });
  const executionCapacity = buildProtectedExecutionCapacityPort(env);
  const startRunRuntime = buildProtectedStartRunRuntime({
    duplicateProbe: admissionRuntime.duplicateProbe,
    admissionGuard: admissionRuntime.admissionGuard,
    executionCapacity,
    observability,
    backpressureMode: env.DVT_START_RUN_BACKPRESSURE_MODE,
    retryAfterSeconds: env.DVT_START_RUN_RETRY_AFTER_SECONDS,
    engine: executionRuntime.engine,
    adapters: executionRuntime.adapters,
    planStore: storageRuntime.planStore,
    planMaterializer: storageRuntime.executablePlanResolver,
    stepTypeRegistry: storageRuntime.stepTypeRegistry,
    workspaceGraphDraftStore: workspaceGraphDraftRuntime.workspaceGraphDraftStore,
    workspaceRoot: storageRuntime.workspaceFilesRoot,
    dbtBundleStore: storageRuntime.dbtBundleStore,
    runExecutionContextStore: storageRuntime.runExecutionContextStore,
    ...(storageRuntime.runExecutionContextReferenceStore === undefined
      ? {}
      : {
          runExecutionContextReferenceStore: storageRuntime.runExecutionContextReferenceStore,
        }),
    dbtExecutionTargetResolver,
    dbtExecutionConnectionBindingVerifier,
    warehouseConnectionCatalog: storageRuntime.warehouseConnectionCatalog,
    postgresCredentialResolver: storageRuntime.postgresCredentialResolver,
  });
  // Construct only after the other assembly steps succeed; no native handle is opened until an
  // authorized infrastructure consumer acquires a session. Keep the gateway out of public ports.
  const localDataRuntime = new DuckDbLocalDataRuntime(env.localData);
  const localData = buildLocalDataCaptureRuntime({
    configuration: env.localData,
    runtime: localDataRuntime,
    authorizer: securityRuntime.commandAuthorizer,
    catalog: storageRuntime.warehouseConnectionCatalog,
    credentials: storageRuntime.postgresCredentialResolver,
    clock: () => new Date(),
    capture: {
      limits: { maxRows: 100000, maxLogicalBytes: 16777216 },
      batchRows: MAX_BATCH_ROWS,
      timeoutMs: 60000,
    },
  });
  return {
    ...(localData === undefined ? {} : { localData }),
    startRunUseCase: startRunRuntime.startRunUseCase,
    startRunRequestBinding: new StartRunRequestBinding(
      startRunRequestStore,
      admissionRuntime.duplicateProbe
    ),
    startRunTelemetry: startRunRuntime.startRunTelemetry,
    authenticator: securityRuntime.authenticator,
    authorizer: securityRuntime.commandAuthorizer,
    workspaceContextQuery: securityRuntime.workspaceContextQuery,
    listProjectsUseCase: securityRuntime.listProjectsUseCase,
    createProjectUseCase: securityRuntime.createProjectUseCase,
    projectGitHub,
    updateProjectDescriptionUseCase: securityRuntime.updateProjectDescriptionUseCase,
    createProjectEnvironmentUseCase: securityRuntime.createProjectEnvironmentUseCase,
    listWorkspacePluginsUseCase: securityRuntime.listWorkspacePluginsUseCase,
    engine: executionRuntime.engine,
    planIntegrityValidator: executionRuntime.planIntegrityValidator,
    runEnrichmentService: executionRuntime.runEnrichmentService,
    runHealthService: executionRuntime.runHealthService,
    runMaintenanceService: executionRuntime.runMaintenanceService,
    adapters: executionRuntime.adapters,
    startRunTargetAdapterRegistry: executionRuntime.startRunTargetAdapterRegistry,
    stateStore: storageRuntime.stateStoreRoles,
    startRunIntentStore: storageRuntime.intentStore,
    planner: startRunRuntime.planner,
    planCompilePlanner: startRunRuntime.planCompilePlanner,
    planStore: storageRuntime.planStore,
    runExecutionContextReferenceReader: new ArtifactBackedRunExecutionContextReferenceReader(
      storageRuntime.runExecutionContextStore,
      storageRuntime.runExecutionContextReferenceStore
    ),
    runExecutionContextInheritanceWriter: new ArtifactBackedRunExecutionContextInheritanceWriter(
      storageRuntime.runExecutionContextStore,
      storageRuntime.runExecutionContextReferenceStore
    ),
    systemClock: storageRuntime.systemClock,
    runExecutionContextBindingPolicy: storageRuntime.runExecutionContextBindingPolicy,
    planValidator: startRunRuntime.planValidator,
    executablePlanResolver: storageRuntime.executablePlanResolver,
    workspaceGraphDraftStore: workspaceGraphDraftRuntime.workspaceGraphDraftStore,
    canvasAuthoringAuthorityStore: canvasAuthoringAuthorityRuntime.canvasAuthoringAuthorityStore,
    canvasAuthoringAuthorityPolicy: canvasAuthoringAuthorityRuntime.canvasAuthoringAuthorityPolicy,
    dbtProjectImport,
    dbtProjectRootRelocation: buildDbtProjectRootRelocationRuntime({
      workspaceFilesRoot: storageRuntime.workspaceFilesRoot,
      authorities: canvasAuthoringAuthorityRuntime.canvasAuthoringAuthorityStore,
      authorityPolicy: canvasAuthoringAuthorityRuntime.canvasAuthoringAuthorityPolicy,
    }),
    workspaceFilesRoot: storageRuntime.workspaceFilesRoot,
    contentAddressedArtifactRuntime: storageRuntime.contentAddressedArtifactRuntime,
    warehouseConnectionCatalog: storageRuntime.warehouseConnectionCatalog,
    postgresCredentialResolver: storageRuntime.postgresCredentialResolver,
    workspaceGraphDraftCapabilityService:
      workspaceGraphDraftRuntime.workspaceGraphDraftCapabilityService,
    canvasPostgresPlans,
    canvasPostgresExperiments,
    entityModel: new EntityModelService(
      entities,
      workspaceGraphDraftRuntime.getWorkspaceGraphDraftUseCase
    ),
    getWorkspaceGraphDraftUseCase: workspaceGraphDraftRuntime.getWorkspaceGraphDraftUseCase,
    saveWorkspaceGraphDraftUseCase: workspaceGraphDraftRuntime.saveWorkspaceGraphDraftUseCase,
    migrate: async () => {
      await securityRuntime.migrateAccessDecisionService();
      await securityRuntime.migrateProjectOnboardingRepository();
      await githubBindings.migrate();
      await securityRuntime.migrateWorkspacePluginCatalogRepository();
      await securityRuntime.ensureAuthAuditSchema();
      await migratePostgresRuntimeStores({
        stateStore: storageRuntime.stateStore,
        startRunIntentStore: storageRuntime.intentStore,
      });
      await storageRuntime.planStore.migrate();
      await startRunRequestStore.migrate();
      await workspaceGraphDraftRuntime.workspaceGraphDraftStore.migrate();
      await entities.migrate();
      await canvasPostgresPlans.migrate();
      await canvasPostgresExperiments.migrate();
      await canvasAuthoringAuthorityRuntime.canvasAuthoringAuthorityStore.migrate();
      await dbtProjectImportProcessStore.migrate();
    },
    close: async () => {
      await closeAllClosers([
        () => localDataRuntime.close(),
        () => executionRuntime.closeAdapters(),
        () => storageRuntime.planStore.close(),
        () => workspaceGraphDraftRuntime.workspaceGraphDraftStore.close(),
        () => canvasAuthoringAuthorityRuntime.canvasAuthoringAuthorityStore.close(),
        () => dbtProjectImportProcessStore.close(),
        () => storageRuntime.stateStore.close(),
        () => storageRuntime.intentStore.close(),
        () => pool.end(),
      ]);
    },
  };
}
