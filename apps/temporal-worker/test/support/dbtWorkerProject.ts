/** Build the real run canary bundle, its private postgres profile and the isolated target. */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import {
  CURRENT_EXECUTION_PLAN_CONTRACT_VERSION,
  CURRENT_EXECUTION_PLAN_SCHEMA_VERSION,
  CURRENT_EXECUTION_PLAN_VERSION,
  parseExecutionPlan,
  type ExecutionPlan,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';
import { Client } from 'pg';
import { c as createTarball } from 'tar';

export async function provisionDbtCanary(
  root: string,
  connectionString: string
): Promise<{
  verify(): Promise<readonly string[]>;
  dispose(): Promise<void>;
}> {
  const schema = 'dbt_worker_' + randomUUID().replaceAll('-', '');
  const url = new globalThis.URL(connectionString);
  const target = {
    type: 'postgres',
    host: url.hostname,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    dbname: decodeURIComponent(url.pathname.slice(1)),
    threads: 1,
    schema,
  };
  const profile = { canary: { target: 'dbt-dev', outputs: { 'dbt-dev': target } } };
  await writeFile(join(root, 'profiles.yml'), JSON.stringify(profile), { mode: 0o600 });
  const client = new Client({ connectionString });
  await client.connect();
  const views = ['s_1', 's_2', 's_3'].map((name) => schema + '.' + name);
  return {
    async verify(): Promise<readonly string[]> {
      const result = await client.query<{ step_id: string }>(
        views.map((view) => 'SELECT step_id FROM ' + view).join(' UNION ALL ') + ' ORDER BY step_id'
      );
      return result.rows.map((row) => row.step_id);
    },
    async dispose(): Promise<void> {
      try {
        await client.query('DROP VIEW IF EXISTS ' + views.join(', '));
        await client.query('DROP SCHEMA IF EXISTS ' + schema + ' RESTRICT');
      } finally {
        await client.end();
      }
    },
  };
}
export async function createDbtProjectBundle(args: {
  canaryRoot: string;
  artifactRoot: string;
  tenantId: string;
}): Promise<{ bundlePath: string; bundleSha256: string; bundleSizeBytes: number }> {
  const projectRoot = join(args.canaryRoot, 'bundle-src');
  const bundleRoot = join(projectRoot, 'bundle');
  await mkdir(join(bundleRoot, 'models'), { recursive: true });
  await writeFile(
    join(bundleRoot, 'dbt_project.yml'),
    'name: canary\nversion: "1.0"\nprofile: canary\nmodel-paths: ["models"]\n'
  );
  for (const stepId of ['s-1', 's-2', 's-3']) {
    await writeFile(
      join(bundleRoot, 'models', `${stepId}.sql`),
      `{{ config(alias='${stepId.replace('-', '_')}') }} select '${stepId}' as step_id\n`
    );
  }

  const temporaryBundlePath = join(args.canaryRoot, 'bundle.tgz');
  await createTarball({ cwd: projectRoot, file: temporaryBundlePath, gzip: true }, ['bundle']);
  const bundleBytes = await readFile(temporaryBundlePath);
  const bundleSha256 = sha256Hex(bundleBytes);
  const bundlePath = join(args.artifactRoot, 'tenants', args.tenantId, bundleSha256);
  await mkdir(dirname(bundlePath), { recursive: true });
  await rename(temporaryBundlePath, bundlePath);

  return {
    bundlePath,
    bundleSha256,
    bundleSizeBytes: bundleBytes.byteLength,
  };
}

export function createDbtExecutionPlan(args: {
  tenantId: string;
  projectId: string;
  environmentId: string;
  runId: string;
}): ExecutionPlan {
  const steps = [
    { stepId: 's-1', kind: 'DBT_MODEL', dependsOn: [] },
    { stepId: 's-2', kind: 'DBT_MODEL', dependsOn: ['s-1'] },
    { stepId: 's-3', kind: 'DBT_MODEL', dependsOn: ['s-2'] },
  ];
  const inputHashSha256 = sha256Hex(
    Buffer.from(`temporal-worker-dbt-canary:${args.runId}`, 'utf8')
  );
  const planId = sha256Hex(
    jcsCanonicalize({
      metadata: {
        planVersion: CURRENT_EXECUTION_PLAN_VERSION,
        inputHashSha256,
      },
      steps,
    })
  );

  return parseExecutionPlan({
    metadata: {
      planId,
      planVersion: CURRENT_EXECUTION_PLAN_VERSION,
      schemaVersion: CURRENT_EXECUTION_PLAN_SCHEMA_VERSION,
      contractVersion: CURRENT_EXECUTION_PLAN_CONTRACT_VERSION,
      inputHashSha256,
      createdAtIso: '2026-05-14T00:00:00.000Z',
      ownership: {
        tenantId: args.tenantId,
        projectId: args.projectId,
        environmentId: args.environmentId,
      },
    },
    observability: {
      extra: {
        transformationFlowRuntime: {
          previewProfile: 'planner-generic-v1',
          executor: 'dbt',
        },
      },
    },
    steps,
  });
}

export function sha256Hex(bytes: Uint8Array | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}
