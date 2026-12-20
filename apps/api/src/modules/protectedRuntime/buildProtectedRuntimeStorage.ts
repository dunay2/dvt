/**
 * Owned concern: assemble the protected-runtime storage and stored-plan
 * dependencies for `apps/api`.
 */

import { PostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import {
  resolveContentAddressedArtifactRuntime,
  resolveRunExecutionContextArtifactStore as resolveCanonicalRunExecutionContextArtifactStore,
  S3RunExecutionContextReferenceStore,
  type DbtProjectBundleArtifactStore,
} from '@dvt/artifacts';
import { asIsoUtcString, createDefaultStepTypeRegistry } from '@dvt/contracts';
import type { ExecutionPlan } from '@dvt/engine';

import { StoredExecutablePlanResolver } from '../../application/services/StoredExecutablePlanResolver.js';
import { ArtifactBackedRunExecutionContextResolver } from '../../infrastructure/startRun/ArtifactBackedRunExecutionContextResolver.js';
import { RunExecutionContextBindingPolicy } from '../../infrastructure/startRun/RunExecutionContextBindingPolicy.js';
import { WorkspaceWarehouseConnectionCatalog } from '../../infrastructure/warehouseSourceImport/WorkspaceWarehouseConnectionCatalog.js';
import { LocalWorkspaceMetadataFileRepository } from '../../infrastructure/workspaceFiles/LocalWorkspaceMetadataFileRepository.js';
import { resolveWorkspaceFilesRoot } from '../../infrastructure/workspaceFiles/resolveWorkspaceFilesRoot.js';
import type { Env } from '../../plugins/env.js';
import { bindStateStoreRoles } from '../stateStoreRoles.js';

import type { RuntimePool } from './shared.js';

export type BuildProtectedRuntimeStorageDeps = {
  readonly PostgresPlanStore: typeof import('@dvt/adapter-postgres').PostgresPlanStore;
  readonly PostgresStateStoreAdapter: typeof import('@dvt/adapter-postgres').PostgresStateStoreAdapter;
  readonly PostgresStartRunIntentStore: typeof import('@dvt/adapter-postgres').PostgresStartRunIntentStore;
  readonly SnapshotProjector: typeof import('@dvt/engine/runtime').SnapshotProjector;
  readonly databaseUrl: string;
  readonly env: Env;
  readonly pool: RuntimePool;
};

export function buildProtectedRuntimeStorage(deps: BuildProtectedRuntimeStorageDeps) {
  const { stateStore, intentStore, planStore } = createPostgresStores(deps);
  const stateStoreRoles = bindStateStoreRoles(stateStore);
  const projector = new deps.SnapshotProjector();
  const stepTypeRegistry = createDefaultStepTypeRegistry();
  const executablePlanResolver = new StoredExecutablePlanResolver({
    fetcher: planStore,
    stepTypeRegistry,
  });
  const systemClock = { nowIsoUtc: () => asIsoUtcString(new Date().toISOString()) };
  const dbtBundleStore = resolveDbtBundleArtifactStore(deps.env);
  const runExecutionContextStore = resolveRunExecutionContextArtifactStore(deps.env);
  const runExecutionContextReferenceStore =
    runExecutionContextStore.kind === 's3'
      ? new S3RunExecutionContextReferenceStore({ bucket: runExecutionContextStore.bucket })
      : undefined;
  const workspaceFilesRoot = resolveWorkspaceFilesRoot(deps.env);
  const contentAddressedArtifactRuntime = resolveContentAddressedArtifactRuntime(
    deps.env,
    workspaceFilesRoot
  );
  const warehouseConnectionCatalog = new WorkspaceWarehouseConnectionCatalog({
    repository: new LocalWorkspaceMetadataFileRepository({ root: workspaceFilesRoot }),
  });
  const postgresCredentialResolver = new PostgresCredentialBindingResolver(
    deps.env.DVT_POSTGRES_CREDENTIAL_BINDINGS
  );
  const runExecutionContextResolver = new ArtifactBackedRunExecutionContextResolver({
    nodeEnv: deps.env.NODE_ENV,
    ...(runExecutionContextStore.kind === 'file'
      ? { fileReadRoot: runExecutionContextStore.rootPath }
      : {}),
  });
  const runExecutionContextBindingPolicy = new RunExecutionContextBindingPolicy({
    bundleStore: dbtBundleStore,
  });

  return {
    stateStore,
    stateStoreRoles,
    intentStore,
    planStore,
    projector,
    stepTypeRegistry,
    executablePlanResolver,
    systemClock,
    workspaceFilesRoot,
    contentAddressedArtifactRuntime,
    warehouseConnectionCatalog,
    postgresCredentialResolver,
    dbtBundleStore,
    runExecutionContextStore,
    runExecutionContextReferenceStore,
    runExecutionContextResolver,
    runExecutionContextBindingPolicy,
  };
}

function createPostgresStores(deps: BuildProtectedRuntimeStorageDeps) {
  const postgres = {
    schema: deps.env.DVT_PG_SCHEMA,
    statementTimeoutMs: deps.env.DVT_PG_STATEMENT_TIMEOUT_MS,
    queryTimeoutMs: deps.env.DVT_PG_QUERY_TIMEOUT_MS,
  };
  const stateStore = new deps.PostgresStateStoreAdapter({
    ...postgres,
    connectionString: deps.databaseUrl,
  });

  const intentStore = new deps.PostgresStartRunIntentStore({
    ...postgres,
    connectionString: deps.databaseUrl,
  });
  const planStore = new deps.PostgresPlanStore({
    ...postgres,
    pool: deps.pool,
    toExecutablePlan: (buildResult) => {
      const plan: ExecutionPlan = buildResult.plan;
      return {
        schemaVersion: plan.metadata.schemaVersion,
        text: JSON.stringify(plan),
      };
    },
  });
  return { stateStore, intentStore, planStore };
}

export type ProtectedRuntimeStorage = ReturnType<typeof buildProtectedRuntimeStorage>;

export function resolveRunExecutionContextArtifactStore(env: Env): DbtProjectBundleArtifactStore {
  return resolveCanonicalRunExecutionContextArtifactStore({
    dbtBundleStoreBackend: env.DVT_DBT_BUNDLE_STORE_BACKEND,
    dbtBundleS3Bucket: env.DVT_DBT_BUNDLE_S3_BUCKET,
    dbtBundleFileRoot: env.DVT_DBT_BUNDLE_FILE_ROOT,
    workspaceFilesRoot: env.DVT_WORKSPACE_FILES_ROOT,
    workingDirectory: process.cwd(),
  });
}

function resolveDbtBundleArtifactStore(env: Env) {
  if (env.DVT_DBT_BUNDLE_STORE_BACKEND === 's3') {
    return {
      kind: 's3' as const,
      bucket: env.DVT_DBT_BUNDLE_S3_BUCKET as string,
    };
  }

  if (env.DVT_DBT_BUNDLE_STORE_BACKEND === 'file') {
    return {
      kind: 'file' as const,
      rootPath: env.DVT_DBT_BUNDLE_FILE_ROOT as string,
    };
  }

  return undefined;
}
