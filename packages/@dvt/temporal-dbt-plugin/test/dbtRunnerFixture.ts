/** Shared materialized project, profile and run identity for dbt runner contract tests. */
import { vi } from 'vitest';

import type { DbtCliPluginRunnerOptions } from '../src/DbtCliPluginRunner.js';

export const INPUT = {
  step: { stepId: 'model.analytics.orders', kind: 'DBT_MODEL', dependsOn: [] },
  executionIdentity: {
    tenantId: 'tenant-1',
    runId: 'run-1',
    environmentId: 'env-1',
  },
  runContext: {
    tenantId: 'tenant-1',
    projectId: 'project-1',
    environmentId: 'env-1',
    runId: 'run-1',
    targetAdapter: 'temporal' as const,
    logicalAttemptId: 1,
    originRunId: 'run-1',
  },
  runExecutionContext: {
    schemaVersion: 'v1.0',
    planId: 'plan-1',
    planVersion: '1.0',
    planSha256: 'a'.repeat(64),
    tenantId: 'tenant-1',
    projectId: 'project-1',
    environmentId: 'env-1',
    targetAdapter: 'temporal' as const,
    createdAtIso: '2026-04-14T00:00:00.000Z',
    createdBy: 'test',
    pluginContexts: {
      dbt: {
        projectBundleRef: {
          uri: `s3://bundle/tenants/tenant-1/${'b'.repeat(64)}`,
          kind: 'dbt-project-bundle',
          sha256: 'b'.repeat(64),
          tenantId: 'tenant-1',
        },
        targetProfile: 'analytics',
        credentialRef: 'env:DBT_PROFILES_DIR',
      },
    },
  },
  pluginContext: {
    projectBundleRef: {
      uri: `s3://bundle/tenants/tenant-1/${'b'.repeat(64)}`,
      kind: 'dbt-project-bundle',
      sha256: 'b'.repeat(64),
      tenantId: 'tenant-1',
    },
    targetProfile: 'analytics',
    credentialRef: 'env:DBT_PROFILES_DIR',
  },
} as const;

export function createRuntimeProfileMaterializer(): DbtCliPluginRunnerOptions['materializeRuntimeProfile'] {
  return vi.fn(async () => ({
    profilesDir: '/tmp/dbt-profile',
    cleanup: vi.fn(async () => undefined),
  }));
}
