/** Start one real host per capacity and retain the identities that Temporal reports. */
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath, URL } from 'node:url';

import type { TestWorkflowEnvironment } from '@temporalio/testing';

import { getOperationalJson, waitForAsync } from './workerLifecycleBarriers.js';

type Deployment = Readonly<{
  connectionString: string;
  taskQueue: string;
  workspaceRoot: string;
  temporal: TestWorkflowEnvironment;
}>;

async function availablePort(): Promise<number> {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const address = socket.address();
  socket.close();
  await once(socket, 'close');
  if (!address || typeof address === 'string') throw new Error('Missing local worker port');
  return address.port;
}

type Worker = { child: ChildProcess; identity: string; port: number; slots: number };
type Pool = {
  identities: readonly { pid: number | undefined; identity: string; slots: number }[];
  stop: () => Promise<void[]>;
  waitForExit: () => Promise<number>;
};

type Mode = 'normal' | 'interrupt' | 'recovery';
async function startWorker(
  fixture: Deployment,
  slots: number,
  index: number,
  mode: Mode
): Promise<Worker> {
  const port = await availablePort();
  const identity = fixture.taskQueue + '-' + mode + '-' + index;
  const args = ['--import', 'tsx'];
  if (mode === 'interrupt') args.push('--import', './test/support/dvtPublicationInterruption.ts');
  const child = spawn(process.execPath, [...args, 'src/server.ts'], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    stdio: 'ignore',
    env: {
      ...process.env,
      NODE_ENV: 'development',
      LOG_LEVEL: 'silent',
      DATABASE_URL: fixture.connectionString,
      DVT_PG_SCHEMA: 'dvt',
      DVT_TEMPORAL_WORKER_RUN_MIGRATIONS: 'false',
      TEMPORAL_ADDRESS: fixture.temporal.address,
      TEMPORAL_NAMESPACE: 'default',
      TEMPORAL_TASK_QUEUE: fixture.taskQueue,
      TEMPORAL_IDENTITY: identity,
      DVT_TEMPORAL_ACTIVITY_SLOTS: String(slots),
      DVT_TEMPORAL_ADMIN_HOST: '127.0.0.1',
      DVT_TEMPORAL_ADMIN_PORT: String(port),
      DVT_TEMPORAL_DVT_POSTGRES_ENABLED: 'true',
      DVT_POSTGRES_CREDENTIAL_BINDINGS: JSON.stringify({
        'postgres:warehouse-a': fixture.connectionString,
      }),
      DVT_WORKSPACE_FILES_ROOT: fixture.workspaceRoot,
    },
  });
  return { child, identity, port, slots };
}

async function stopWorker(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const done = once(child, 'exit');
  child.kill('SIGTERM');
  const timeout = setTimeout(() => child.kill('SIGKILL'), 10_000);
  try {
    await done;
  } finally {
    clearTimeout(timeout);
  }
}

export async function startPublicationWorkers(
  fixture: Deployment,
  capacities: readonly number[],
  mode: Mode = 'normal'
): Promise<Pool> {
  const workers: Worker[] = [];
  const stop = (): Promise<void[]> => Promise.all(workers.map(({ child }) => stopWorker(child)));
  try {
    for (const [index, slots] of capacities.entries()) {
      const worker = await startWorker(fixture, slots, index, mode);
      workers.push(worker);
      const ready = await waitForAsync(async () => {
        if (worker.child.exitCode !== null) return 'exited';
        const response = await getOperationalJson(worker.port, '/readyz');
        return response.status === 200 && response.body.activitySlots === slots;
      });
      if (ready !== true) throw new Error('Worker exited before readiness: ' + worker.identity);
    }
    const identities = workers.map(({ child, identity, slots }) => ({
      pid: child.pid,
      identity,
      slots,
    }));
    return {
      identities,
      stop,
      waitForExit: () => waitForAsync(async () => workers[0]!.child.exitCode ?? false, 30000),
    };
  } catch (error) {
    await stop();
    throw error;
  }
}
