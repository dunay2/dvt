/** Bound Airflow proof inputs, process boundaries and the public evidence we send back to Chrome. */
import path from 'node:path';

import { expect, it } from 'vitest';

import { airflowDockerArgs } from '../../cypress/node/dbtAirflow';
import { airflowProofInput } from '../../cypress/node/dbtAirflowRequest';
import { readAirflowReceipt } from '../../cypress/node/dbtAirflowReceipt';

const spec = 'cypress/e2e/dbt/dbt-airflow-live.cy.ts';
const env = {
  DVT_SELECTED_CLOSURE_CYPRESS_RUNTIME: 'native',
  CYPRESS_postgresTargetSchema: 'dvt_live_selected_closure_12345_67',
  CYPRESS_workspaceTenantId: 'tenant',
  CYPRESS_workspaceProjectId: 'project',
  CYPRESS_workspaceEnvironmentId: 'dev',
  CYPRESS_apiBaseUrl: 'http://127.0.0.1:3300',
  CYPRESS_apiBearerToken: 'test.header.signature',
};
const planDigest = 'a'.repeat(64);
const input = {
  planRef: {
    uri: 'store://plans/1',
    sha256: planDigest,
    schemaVersion: '1',
    planId: 'p',
    planVersion: '1',
  },
  selection: { mode: 'explicit', nodeIds: ['model.airflow_revenue.revenue'] },
};
const evidence = {
  dagRunId: 'manual__2026-12-21T00:00:00+00:00',
  dagState: 'success',
  runId: 'run_01a296c8-6f59-70b7-b32f-350bd6b666ca',
  status: 'COMPLETED',
  attempts: 2,
  denied: 401,
  duplicate: true,
  planDigest,
  fileDigest: 'b'.repeat(64),
};

function output(changes: Record<string, unknown> = {}): string {
  return 'RAVEN_AIRFLOW_EVIDENCE ' + JSON.stringify({ ...evidence, ...changes }) + '\n';
}

it('allocates one key per submission and binds the command to the disposable principal and scope', () => {
  const request = airflowProofInput({ spec, env }, input);
  expect(request.command).toEqual({
    ...input,
    tenantId: 'tenant',
    projectId: 'project',
    environmentId: 'dev',
    targetAdapter: 'temporal',
  });
  expect(request.token).toBe(env.CYPRESS_apiBearerToken);
  expect(request.key).toMatch(/^start-run:[0-9a-f-]{36}$/u);
  expect(airflowProofInput({ spec, env }, input).key).not.toBe(request.key);
});

it.each([
  { DVT_SELECTED_CLOSURE_CYPRESS_RUNTIME: 'docker' },
  { CYPRESS_apiBaseUrl: 'http://127.0.0.1:3300@remote.example' },
  { CYPRESS_postgresTargetSchema: 'public' },
  { CYPRESS_workspaceProjectId: 'other' },
  { CYPRESS_workspaceTenantId: 'other' },
  { CYPRESS_workspaceEnvironmentId: 'prod' },
  { CYPRESS_apiBearerToken: 'invalid\nheader' },
])('refuses mismatched runtime settings %#', (change) => {
  expect(() => airflowProofInput({ spec, env: { ...env, ...change } }, input)).toThrow(/runtime/);
});

it('does not make the Airflow task available to another spec', () => {
  expect(() => airflowProofInput({ spec: 'nested/' + spec, env }, input)).toThrow(/runtime/);
});

it.each([
  { ...input, selection: { ...input.selection, mode: 'upstream' } },
  { ...input, url: 'https://other.invalid' },
  { ...input, executable: 'unsafe' },
  { ...input, token: 'untrusted' },
  { ...input, selection: { mode: 'explicit', nodeIds: ['model.other.revenue'] } },
  { ...input, planRef: { ...input.planRef, sha256: 'bad' } },
  { ...input, planRef: { ...input.planRef, credentials: 'hidden' } },
  null,
])('rejects invalid or extended browser input %#', (other) => {
  expect(() => airflowProofInput({ spec, env }, other)).toThrow(/preview/);
});

it('mounts only the read-only DAG, with bounded disposable state and no token in argv', () => {
  const file = path.resolve('cypress/node/dbtAirflowDag.py');
  const args = airflowDockerArgs(file);
  expect(args).toEqual(
    expect.arrayContaining([
      '--rm',
      '--init',
      '--read-only',
      '--tmpfs',
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges',
    ])
  );
  expect(args.filter((arg) => arg.includes('type=bind'))).toEqual([
    'type=bind,src=' + file + ',dst=/opt/airflow/dags/raven_dbt.py,readonly',
  ]);
  expect(args.join(' ')).toMatch(/apache\/airflow:slim-[^ ]+@sha256:[a-f0-9]{64}/u);
  expect(args.join(' ')).not.toMatch(/--privileged|docker\.sock|test\.header|password|Bearer/iu);
  expect(() => airflowDockerArgs(file + ',other')).toThrow();
});

it('retains the native DAG outcome for success and terminal dbt failure', () => {
  expect(readAirflowReceipt('init\n' + output())).toEqual(evidence);
  const failed = { status: 'FAILED', dagState: 'failed' };
  expect(readAirflowReceipt(output(failed))).toEqual({ ...evidence, ...failed });
});

it.each([
  output({ attempts: 1 }),
  output({ duplicate: false }),
  output({ denied: 202 }),
  output({ status: 'RUNNING' }),
  output({ dagState: 'failed' }),
  output({ planDigest: 'invalid' }),
  output({ runId: 'run_invalid' }),
  output({ fileDigest: 'unknown' }),
  output({ token: 'secret' }),
  output() + output(),
  'RAVEN_AIRFLOW_EVIDENCE secret',
  'secret',
])('fails closed without leaking Airflow output %#', (data) => {
  expect(() => readAirflowReceipt(data)).toThrow(/^Invalid Airflow evidence$/u);
});
