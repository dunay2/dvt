import { describe, expect, it, vi } from 'vitest';

import { buildApp } from '../../src/app.js';

import {
  BASE_APP_ENV,
  DATABASE_APP_ENV,
  OIDC_APP_ENV,
  mergeEnv,
  withEnvPatch,
} from './appEnvTestSupport.js';
import { withProtectedRuntimeApp } from './protectedRuntimeAppTestSupport.js';

describe('buildApp protected runtime composition', () => {
  it('migrates embedded access decisions before serving protected runtime routes', async () => {
    const queryMock = vi.fn(async () => ({ rows: [] }));
    await withProtectedRuntimeApp(
      async ({ app }, migrations) => {
        await app.ready();

        expect(
          Object.fromEntries(
            Object.entries(migrations).map(([name, spy]) => [name, spy.mock.calls.length])
          )
        ).toEqual({
          authAuditSchema: 1,
          accessDecision: 1,
          projectOnboarding: 1,
          projectGitHubBindings: 1,
          workspacePluginCatalog: 1,
          planStore: 1,
          stateStore: 1,
          intentStore: 1,
          requestIdentity: 1,
          entityModels: 1,
          workspaceGraphDraftStore: 1,
          canvasPostgresPlans: 1,
          canvasPostgresExperiments: 1,
          canvasAuthoringAuthorityStore: 1,
          dbtProjectImportProcessStore: 1,
        });
        expect(migrations.projectOnboarding).toHaveBeenCalledBefore(
          migrations.projectGitHubBindings
        );
        expect(queryMock).not.toHaveBeenCalled();
      },
      { queryMock }
    );
  });

  it('fails fast when OIDC is enabled without DATABASE_URL', async () => {
    await withEnvPatch(
      mergeEnv(BASE_APP_ENV, OIDC_APP_ENV, { DATABASE_URL: undefined }),
      async () => {
        await expect(() => buildApp()).rejects.toThrow(
          /DATABASE_URL is required when OIDC-protected runtime routes are enabled/
        );
      }
    );
  });

  it('fails fast when protected runtime is enabled without Temporal configuration', async () => {
    await withEnvPatch(
      mergeEnv(BASE_APP_ENV, DATABASE_APP_ENV, OIDC_APP_ENV, {
        TEMPORAL_ADDRESS: undefined,
        TEMPORAL_NAMESPACE: undefined,
        TEMPORAL_TASK_QUEUE: undefined,
      }),
      async () => {
        let built: Awaited<ReturnType<typeof buildApp>> | undefined;

        try {
          await expect(
            (async () => {
              built = await buildApp();
            })()
          ).rejects.toThrow(
            /TEMPORAL_ADDRESS is required when OIDC-protected runtime routes are enabled/
          );
        } finally {
          await built?.app.close();
        }
      }
    );
  });
});
