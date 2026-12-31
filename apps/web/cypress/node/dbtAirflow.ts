/** Permit just the disposable dbt proof to invoke the fixed local Airflow DAG. */
import { execFile } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import path from 'node:path';

import { readAirflowReceipt } from './dbtAirflowReceipt';
import { airflowProofInput, type ProofRequest } from './dbtAirflowRequest';

const IMAGE =
  'apache/airflow:slim-3.4.1-python3.12@sha256:905da62be50f8121ff4ee61efd567bf196ac575dd86f5fce487fdb53ef06f4f8';
const DAG = '/opt/airflow/dags/raven_dbt.py';
export function airflowDockerArgs(file: string): string[] {
  const error = new Error('Invalid DAG path');
  if (!path.isAbsolute(file) || path.basename(file) !== 'dbtAirflowDag.py') throw error;
  if (/[,"\r\n]/u.test(file)) throw error;
  return [
    'run',
    '--rm',
    '--init',
    '-i',
    '--log-driver=none',
    '--read-only',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges',
    '--pids-limit=192',
    '--memory=1g',
    '--tmpfs',
    '/tmp:rw,nosuid,nodev,size=200m',
    '--mount',
    'type=bind,src=' + file + ',dst=' + DAG + ',readonly',
    ...(process.platform === 'linux' ? ['--add-host', 'host.docker.internal:host-gateway'] : []),
    '-e',
    'AIRFLOW_HOME=/tmp/airflow',
    '-e',
    'AIRFLOW__CORE__DAGS_FOLDER=/opt/airflow/dags',
    '-e',
    'AIRFLOW__CORE__LOAD_EXAMPLES=False',
    '-e',
    'AIRFLOW__USAGE_DATA_COLLECTION__ENABLED=False',
    '-e',
    'PYTHONDONTWRITEBYTECODE=1',
    '--entrypoint',
    '/usr/bin/timeout',
    IMAGE,
    '180',
    'python',
    '-u',
    DAG,
  ];
}

function execute(args: string[], request: ProofRequest): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      'docker',
      args,
      { windowsHide: true, timeout: 210_000, maxBuffer: 2_000_000 },
      (error, stdout) => {
        if (!error) {
          resolve(stdout);
          return;
        }
        const stage = stdout
          .match(
            /^RAVEN_STAGE (?:setup|denial|start|retry|observe|selection|provenance|receipt|finished)$/gmu
          )
          ?.at(-1);
        reject(new Error('Airflow proof failed at ' + (stage ?? 'launch')));
      }
    );
    child.stdin?.on('error', () => reject(new Error('Cannot send Airflow proof request')));
    child.stdin?.end(JSON.stringify(request));
  });
}

export function registerAirflowProof(on: Cypress.PluginEvents, root: string): void {
  let activeSpec = '';
  on('before:spec', (spec) => {
    activeSpec = spec.relative.replaceAll('\\', '/');
  });
  on('task', {
    async runDbtAirflow(input: unknown) {
      const request = airflowProofInput({ spec: activeSpec, env: process.env }, input);
      const file = path.resolve(root, 'cypress/node/dbtAirflowDag.py');
      if ((await realpath(file)) !== file) throw new Error('Unexpected Airflow DAG path');
      const stdout = await execute(airflowDockerArgs(file), request);
      return readAirflowReceipt(stdout);
    },
  });
}
