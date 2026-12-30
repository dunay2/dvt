import { type MockInstance, vi } from 'vitest';

import * as pgPool from '../../src/db/pool.js';
import { PostgresAuthAuditAdapter } from '../../src/infrastructure/audit/PostgresAuthAuditAdapter.js';
import { EmbeddedAccessDecisionService } from '../../src/infrastructure/auth/embeddedAccessDecisionService.js';
import { EmbeddedProjectOnboardingRepository } from '../../src/infrastructure/auth/embeddedProjectOnboardingRepository.js';
import { PostgresCanvasAuthoringAuthorityStore } from '../../src/infrastructure/canvasAuthoringAuthority/PostgresCanvasAuthoringAuthorityStore.js';
import { PostgresDbtProjectImportProcessStore } from '../../src/infrastructure/dbt/PostgresDbtProjectImportProcessStore.js';
import { PostgresCanvasExperimentStore } from '../../src/infrastructure/postgres/experiment/PostgresCanvasExperimentStore.js';
import { PostgresCanvasPlanStore } from '../../src/infrastructure/postgres/PostgresCanvasPlanStore.js';
import { PostgresEntityModelStore } from '../../src/infrastructure/postgres/PostgresEntityModelStore.js';
import { PostgresProjectGitHubBindingStore } from '../../src/infrastructure/projectGitHub/PostgresProjectGitHubBindingStore.js';
import { PostgresStartRunRequestIdentityStore } from '../../src/infrastructure/startRun/PostgresStartRunRequestIdentityStore.js';
import { PostgresWorkspaceGraphDraftStore } from '../../src/infrastructure/workspaceGraphDraft/PostgresWorkspaceGraphDraftStore.js';
import { EmbeddedWorkspacePluginCatalogRepository } from '../../src/infrastructure/workspacePlugins/EmbeddedWorkspacePluginCatalogRepository.js';

import {
  BASE_APP_ENV,
  DATABASE_APP_ENV,
  OIDC_APP_ENV,
  TEMPORAL_APP_ENV,
  type AppEnvPatch,
  type BuiltApp,
  mergeEnv,
  withAppEnv,
} from './appEnvTestSupport.js';

const adapterPostgres = await import('@dvt/adapter-postgres');
const { PostgresPlanStore, PostgresStartRunIntentStore, PostgresStateStoreAdapter } =
  adapterPostgres;

type MigrationSpy = MockInstance<() => Promise<void>>;
type ProtectedRuntimeMigrationCalls = Record<
  | 'authAuditSchema'
  | 'accessDecision'
  | 'projectOnboarding'
  | 'projectGitHubBindings'
  | 'workspacePluginCatalog'
  | 'planStore'
  | 'stateStore'
  | 'intentStore'
  | 'requestIdentity'
  | 'entityModels'
  | 'workspaceGraphDraftStore'
  | 'canvasPostgresPlans'
  | 'canvasPostgresExperiments'
  | 'canvasAuthoringAuthorityStore'
  | 'dbtProjectImportProcessStore',
  MigrationSpy
>;

function captureMigration(store: { migrate(): Promise<void> }): MigrationSpy {
  return vi.spyOn(store, 'migrate').mockResolvedValue(undefined);
}

function patchProtectedRuntimeMigrations(): ProtectedRuntimeMigrationCalls {
  return {
    authAuditSchema: vi
      .spyOn(PostgresAuthAuditAdapter.prototype, 'ensureSchema')
      .mockResolvedValue(undefined),
    accessDecision: captureMigration(EmbeddedAccessDecisionService.prototype),
    projectOnboarding: captureMigration(EmbeddedProjectOnboardingRepository.prototype),
    projectGitHubBindings: captureMigration(PostgresProjectGitHubBindingStore.prototype),
    workspacePluginCatalog: captureMigration(EmbeddedWorkspacePluginCatalogRepository.prototype),
    planStore: captureMigration(PostgresPlanStore.prototype),
    stateStore: captureMigration(PostgresStateStoreAdapter.prototype),
    requestIdentity: captureMigration(PostgresStartRunRequestIdentityStore.prototype),
    entityModels: captureMigration(PostgresEntityModelStore.prototype),
    intentStore: captureMigration(PostgresStartRunIntentStore.prototype),
    workspaceGraphDraftStore: captureMigration(PostgresWorkspaceGraphDraftStore.prototype),
    canvasPostgresPlans: captureMigration(PostgresCanvasPlanStore.prototype),
    canvasPostgresExperiments: captureMigration(PostgresCanvasExperimentStore.prototype),
    canvasAuthoringAuthorityStore: captureMigration(
      PostgresCanvasAuthoringAuthorityStore.prototype
    ),
    dbtProjectImportProcessStore: captureMigration(PostgresDbtProjectImportProcessStore.prototype),
  };
}

function mockPgPool(queryMock = vi.fn(async () => ({ rows: [{ ok: 1 }] }))): {
  mockRestore(): void;
} {
  return vi.spyOn(pgPool, 'getPgPool').mockReturnValue({
    query: queryMock,
    end: vi.fn(async () => undefined),
  } as never);
}

export type PgQueryMock = Parameters<typeof mockPgPool>[0];

export async function withMockedPgPool<T>(
  queryMock: PgQueryMock,
  run: () => Promise<T>
): Promise<T> {
  const getPgPoolSpy = mockPgPool(queryMock);

  try {
    return await run();
  } finally {
    getPgPoolSpy.mockRestore();
  }
}

export async function withProtectedRuntimeApp<T>(
  run: (built: BuiltApp, migrations: ProtectedRuntimeMigrationCalls) => Promise<T>,
  options?: {
    readonly env?: AppEnvPatch;
    readonly queryMock?: PgQueryMock;
  }
): Promise<T> {
  const migrations = patchProtectedRuntimeMigrations();
  try {
    return await withMockedPgPool(options?.queryMock, () =>
      withAppEnv(
        mergeEnv(
          BASE_APP_ENV,
          DATABASE_APP_ENV,
          OIDC_APP_ENV,
          TEMPORAL_APP_ENV,
          options?.env ?? {}
        ),
        (built) => run(built, migrations)
      )
    );
  } finally {
    for (const migration of Object.values(migrations)) migration.mockRestore();
  }
}
