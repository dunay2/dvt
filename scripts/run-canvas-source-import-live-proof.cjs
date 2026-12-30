#!/usr/bin/env node
/**
 * Owned concern: boot a live protected-runtime browser proof lane for
 * contextual Canvas source import.
 */
const { spawnSync } = require('node:child_process');
const { spawnLiveProofProcess, terminateLiveProofProcess } = require('./live-proof-process.cjs');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const {
  prepareLiveProofDbtAnalyzerProfile,
  resolveLiveProofDbtExecutable,
} = require('./run-selected-closure-live-proof.cjs');
const { pathToFileURL } = require('node:url');

const { defaultPgUrl } = require('./run-local-postgres.cjs');
const { startCompiledLiveProofWeb } = require('./live-proof-web-runtime.cjs');
const { buildLiveCypressInvocation } = require('./live-cypress-invocation.cjs');
const { seedInitialTenantGrant, createGovernedProject } = require('./live-governed-project.cjs');
const {
  allocateDisposablePostgresDatabase,
  installDisposablePostgresInterruptCleanup,
} = require('./disposable-postgres-database.cjs');
const {
  buildLocalDbtArtifactEnv,
  waitForUrlOrProcessExit,
  resolvePostgresCredentialBindings,
  seedLocalPostgresProofData,
} = require('./run-dev-stack.cjs');
const {
  LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS,
  resolveDevWorkspaceScope,
  startLocalProtectedRuntimeAuth,
} = require('./run-dev-stack.auth.cjs');

function spawnProcess(name, args, environment) {
  const windows = process.platform === 'win32';
  return spawnLiveProofProcess(name, windows ? 'pnpm.cmd' : 'pnpm', args, {
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, ...environment },
    shell: windows,
  });
}

async function prepareSourceWorkspace(root, databaseUrl, schema, env) {
  const profile = {
    DATABASE_URL: databaseUrl,
    DVT_PG_SCHEMA: schema,
    DVT_DBT_ANALYZER_PROFILES_DIR: path.join(root, 'profiles'),
  };
  await prepareLiveProofDbtAnalyzerProfile(profile);
  return {
    ...profile,
    DVT_DBT_ANALYZER_BIN: resolveLiveProofDbtExecutable(env),
    ...buildLocalDbtArtifactEnv({
      DVT_DBT_BUNDLE_FILE_ROOT: path.join(root, 'bundles'),
      DVT_WORKSPACE_FILES_ROOT: path.join(root, 'workspace-files'),
    }),
  };
}

class CanvasSourceImportLiveProofRunner {
  constructor(
    env = process.env,
    specFiles = ['canvas-source-identity-live.cy.ts', 'canvas-source-import-live-clean.cy.ts']
  ) {
    this.env = env;
    this.apiPort = 3300;
    this.webPort = 4174;
    this.readyTimeoutMs = 240_000;
    this.pollIntervalMs = 500;
    this.postgresBootstrapScript = path.resolve(__dirname, 'run-local-postgres.cjs');
    this.temporalPackageRoot = path.resolve(__dirname, '../packages/@dvt/adapter-temporal');
    this.webPackageRoot = path.resolve(__dirname, '../apps/web');
    const selectedSpecs = Array.isArray(specFiles) ? specFiles : [specFiles];
    this.localSpecPaths = selectedSpecs.map((file) =>
      path.resolve(this.webPackageRoot, 'cypress/e2e/canvas/' + file)
    );
    this.specPath = selectedSpecs
      .map((file) => '/repo/apps/web/cypress/e2e/canvas/' + file)
      .join(',');
    this.cypressImage = 'cypress/included:15.21.2';
    this.localAuthHost = '127.0.0.1';
    this.apiBindHost = '0.0.0.0';
    this.webBindHost = '0.0.0.0';
    this.processHandles = [];
  }

  allocateLiveProofSchema() {
    return `dvt_live_source_import_${Date.now()}_${process.pid}`;
  }

  allocateSourceImportRunId() {
    return `${Date.now().toString(36)}-${process.pid.toString(36)}`;
  }

  formatWorkspaceOptions(scopes, key) {
    return [...new Set(scopes.map((scope) => scope[key]))]
      .map((value) => `${value}|${value}`)
      .join(',');
  }

  buildApiProcessArgs() {
    return ['--filter', 'dvt-api', 'exec', 'tsx', 'watch', 'src/server.ts'];
  }

  waitForUrl(handle, url, validator, label) {
    return waitForUrlOrProcessExit(
      url,
      validator,
      this.readyTimeoutMs,
      this.pollIntervalMs,
      label,
      handle
    );
  }

  ensureLocalPostgresReady() {
    const result = spawnSync(process.execPath, [this.postgresBootstrapScript, 'up'], {
      stdio: 'inherit',
      env: this.env,
      windowsHide: true,
    });

    if (result.error) {
      throw result.error;
    }

    if (result.status !== 0) {
      throw new Error(`Local Postgres bootstrap failed with exit code ${result.status}`);
    }
  }

  async loadTemporalTesting() {
    const temporalTestingEntry = require.resolve('@temporalio/testing', {
      paths: [this.temporalPackageRoot],
    });

    return import(pathToFileURL(temporalTestingEntry).href);
  }

  buildTemporalTimeSkippingOptions() {
    const temporalServerPath = String(this.env.DVT_TEMPORAL_TEST_SERVER_PATH ?? '').trim();

    if (temporalServerPath.length === 0) {
      return undefined;
    }

    return {
      server: {
        executable: {
          type: 'existing-path',
          path: temporalServerPath,
        },
      },
    };
  }

  buildTemporalEnvironmentStartError(error) {
    const originalMessage = error instanceof Error ? error.message : String(error);
    const configuredPath = String(this.env.DVT_TEMPORAL_TEST_SERVER_PATH ?? '').trim();
    const configuredPathDetail =
      configuredPath.length > 0
        ? `Configured DVT_TEMPORAL_TEST_SERVER_PATH: ${configuredPath}.`
        : 'Set DVT_TEMPORAL_TEST_SERVER_PATH to a local temporal-test-server binary to run this proof without network access.';

    return new Error(
      `Failed to start the Temporal test server for the Source Import live proof. ${configuredPathDetail} Original error: ${originalMessage}`
    );
  }

  async createTemporalEnvironment(TestWorkflowEnvironment) {
    const timeSkippingOptions = this.buildTemporalTimeSkippingOptions();

    try {
      if (timeSkippingOptions) {
        return await TestWorkflowEnvironment.createTimeSkipping(timeSkippingOptions);
      }

      return await TestWorkflowEnvironment.createTimeSkipping();
    } catch (error) {
      throw this.buildTemporalEnvironmentStartError(error);
    }
  }

  buildCypressInvocation(args, platform = process.platform) {
    const host = platform === 'win32' ? '127.0.0.1' : 'host.docker.internal';
    return buildLiveCypressInvocation({
      platform,
      inheritedEnv: this.env,
      repoRoot: path.resolve(__dirname, '..'),
      webPackageRoot: this.webPackageRoot,
      localSpecPaths: this.localSpecPaths,
      containerSpecPaths: this.specPath.split(','),
      cypressImage: this.cypressImage,
      cypressEnv: {
        baseUrl: `http://${host}:${args.webPort}`,
        apiBaseUrl: `http://${host}:${args.apiPort}`,
        apiBearerToken: args.apiBearerToken,
        workspaceTenantId: args.workspaceScope.tenantId,
        workspaceProjectId: args.workspaceScope.projectId,
        workspaceEnvironmentId: args.workspaceScope.environmentId,
        firstAuthoringProjectId: args.workspaceScope.projectId,
        secondaryWorkspaceTenantId: args.secondaryWorkspaceScope.tenantId,
        secondaryWorkspaceProjectId: args.secondaryWorkspaceScope.projectId,
        secondaryWorkspaceEnvironmentId: args.secondaryWorkspaceScope.environmentId,
        firstAuthoringRunId: args.sourceImportRunId,
        postgresDatabaseName: args.postgresDatabaseName,
        requireLiveProtectedRuntime: '1',
      },
    });
  }

  async runCypress(args) {
    const invocation = this.buildCypressInvocation(args);
    const cypress = spawnLiveProofProcess(
      'source-import-browser',
      invocation.command,
      invocation.args,
      invocation.options
    );
    this.processHandles.push(cypress);
    const { code: exitCode } = await cypress.completion;
    if (typeof exitCode !== 'number' || exitCode !== 0) {
      throw new Error(`Cypress live source-import proof failed with exit code ${exitCode}`);
    }
  }

  async shutdown(processContext) {
    const results = await Promise.allSettled(
      this.processHandles.map((handle) => terminateLiveProofProcess(handle))
    );
    const cleanup = await Promise.allSettled([
      processContext.localProtectedRuntimeAuth?.close(),
      processContext.temporalEnv?.teardown(),
      processContext.disposeWorkspace?.(),
    ]);
    const failures = [...results, ...cleanup]
      .filter((result) => result.status === 'rejected')
      .map((result) => result.reason);
    if (failures.length) throw new AggregateError(failures, 'Source proof cleanup failed');
  }

  async run() {
    this.ensureLocalPostgresReady();
    const lease = await allocateDisposablePostgresDatabase(defaultPgUrl, 'source_import');
    const databaseUrl = lease.url;
    const processContext = {
      temporalEnv: null,
      localProtectedRuntimeAuth: null,
    };
    const liveProofSchema = this.allocateLiveProofSchema();
    const sourceImportRunId = this.allocateSourceImportRunId();
    const baseWorkspaceScope = resolveDevWorkspaceScope(this.env);
    const removeInterruptCleanup = installDisposablePostgresInterruptCleanup(lease, () =>
      this.shutdown(processContext)
    );

    try {
      const root = await mkdtemp(path.join(tmpdir(), 'dvt-live-source-'));
      processContext.disposeWorkspace = () =>
        rm(root, { recursive: true, force: true, maxRetries: 3 });
      const workspace = await prepareSourceWorkspace(root, databaseUrl, liveProofSchema, this.env);
      const { TestWorkflowEnvironment } = await this.loadTemporalTesting();
      await seedLocalPostgresProofData(databaseUrl);

      processContext.temporalEnv = await this.createTemporalEnvironment(TestWorkflowEnvironment);
      processContext.localProtectedRuntimeAuth = await startLocalProtectedRuntimeAuth({
        env: this.env,
        host: this.localAuthHost,
        assertedProjectIds: [],
      });

      const apiHandle = spawnProcess('api-source-import-proof', this.buildApiProcessArgs(), {
        ...this.env,
        ...workspace,
        HOST: this.apiBindHost,
        PORT: String(this.apiPort),
        DVT_POSTGRES_CREDENTIAL_BINDINGS: resolvePostgresCredentialBindings(databaseUrl, this.env),
        DVT_READYZ_ENABLED: 'true',
        DVT_VERSION_ENABLED: 'true',
        DVT_DB_READY_ENABLED: 'true',
        DVT_TEMPORAL_DBT_ENABLED: 'true',
        TEMPORAL_ADDRESS: processContext.temporalEnv.connection.options.address,
        TEMPORAL_NAMESPACE: processContext.temporalEnv.namespace,
        TEMPORAL_TASK_QUEUE: 'dvt-temporal',
        ...processContext.localProtectedRuntimeAuth.oidcEnv,
      });
      this.processHandles.push(apiHandle);

      for (const endpoint of ['healthz', 'db/ready', 'readyz', 'version']) {
        await this.waitForUrl(
          apiHandle,
          `http://127.0.0.1:${this.apiPort}/${endpoint}`,
          (response) => response.statusCode === 200,
          `API ${endpoint}`
        );
      }

      await seedInitialTenantGrant({
        databaseUrl,
        schema: liveProofSchema,
        principalId: processContext.localProtectedRuntimeAuth.principalId,
        tenantActions: LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS,
        tenantId: baseWorkspaceScope.tenantId,
      });

      const apiBaseUrl = `http://127.0.0.1:${this.apiPort}`;
      const bearerToken = processContext.localProtectedRuntimeAuth.webEnv.VITE_API_BEARER_TOKEN;
      const sourceImportWorkspaceScope = await createGovernedProject({
        apiBaseUrl,
        bearerToken,
        tenantId: baseWorkspaceScope.tenantId,
        name: `Source import ${sourceImportRunId}`,
        idempotencyKey: `source-import-${sourceImportRunId}-a`,
      });
      const secondaryWorkspaceScope = await createGovernedProject({
        apiBaseUrl,
        bearerToken,
        tenantId: baseWorkspaceScope.tenantId,
        name: `Source import ${sourceImportRunId} B`,
        idempotencyKey: `source-import-${sourceImportRunId}-b`,
      });
      const workspaceScopes = [sourceImportWorkspaceScope, secondaryWorkspaceScope];

      await startCompiledLiveProofWeb(
        {
          host: this.webBindHost,
          port: this.webPort,
          timeout: this.readyTimeoutMs,
          interval: this.pollIntervalMs,
          environment: {
            ...this.env,
            VITE_API_BASE_URL: `http://${
              process.platform === 'win32' ? '127.0.0.1' : 'host.docker.internal'
            }:${this.apiPort}`,
            ...processContext.localProtectedRuntimeAuth.webEnv,
            VITE_DEFAULT_TENANT_ID: sourceImportWorkspaceScope.tenantId,
            VITE_DEFAULT_PROJECT_ID: sourceImportWorkspaceScope.projectId,
            VITE_DEFAULT_ENVIRONMENT_ID: sourceImportWorkspaceScope.environmentId,
            VITE_TENANT_OPTIONS: this.formatWorkspaceOptions(workspaceScopes, 'tenantId'),
            VITE_PROJECT_OPTIONS: this.formatWorkspaceOptions(workspaceScopes, 'projectId'),
            VITE_ENVIRONMENT_OPTIONS: this.formatWorkspaceOptions(workspaceScopes, 'environmentId'),
            VITE_GIT_BRANCH: 'main',
            VITE_GIT_SHA: 'local',
            VITE_GIT_REPO: 'dunay2/dvt',
            VITE_GRAPH_ARTIFACT_PATH: 'pipelines/sales_pipeline.yaml',
            VITE_PLATFORM_HEALTH_OPTIONAL_PROBES: '',
          },
        },
        this.processHandles,
        { spawnProcess, waitForUrlOrProcessExit }
      );

      await this.runCypress({
        apiPort: this.apiPort,
        webPort: this.webPort,
        apiBearerToken: processContext.localProtectedRuntimeAuth.webEnv.VITE_API_BEARER_TOKEN,
        workspaceScope: sourceImportWorkspaceScope,
        secondaryWorkspaceScope,
        sourceImportRunId,
        postgresDatabaseName: lease.name,
      });
    } finally {
      removeInterruptCleanup();
      try {
        await this.shutdown(processContext);
      } finally {
        await lease.dispose();
      }
    }
  }
}

async function main() {
  await new CanvasSourceImportLiveProofRunner().run();
}

module.exports = {
  CanvasSourceImportLiveProofRunner,
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
