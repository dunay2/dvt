/** Owned concern: synchronize observable worker lifecycle boundaries. */
import { expect } from 'vitest';

import type { createOperationalServer } from '../../src/ops/OperationalServer.js';
import { TemporalWorkerMonitor } from '../../src/ops/TemporalWorkerMonitor.js';
import { loadEnv } from '../../src/plugins/env.js';
interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

export function deferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((accept) => {
    resolve = accept;
  });
  return { promise, resolve };
}

export async function withDeadline<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Lifecycle barrier was not reached')), 1000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export async function waitFor(predicate: () => boolean, timeoutMs = 100): Promise<void> {
  const startedAt = Date.now();

  while (!predicate()) {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error('Condition not met before timeout');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

export async function waitForAsync<T>(
  predicate: () => Promise<T | false>,
  timeoutMs = 60_000
): Promise<T> {
  const startedAt = Date.now();
  let lastError: Error | undefined;

  while (Date.now() - startedAt <= timeoutMs) {
    try {
      const result = await predicate();
      if (result !== false) {
        return result;
      }
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error(`Condition not met before timeout${lastError ? `: ${lastError.message}` : ''}`);
}

export async function getOperationalJson(
  port: number,
  path: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await globalThis.fetch(`http://127.0.0.1:${port}${path}`);
  return {
    status: response.status,
    body: (await response.json()) as Record<string, unknown>,
  };
}

export async function expectReadiness(
  server: Pick<ReturnType<typeof createOperationalServer>, 'getAddress'>,
  ready: boolean
): Promise<void> {
  const address = server.getAddress();
  if (address === null) throw new Error('Operational server not listening');
  const response = await getOperationalJson(address.port, '/readyz');
  expect(response.status).toBe(ready ? 200 : 503);
  expect(response.body.ready).toBe(ready);
}

export function createMonitor(): TemporalWorkerMonitor {
  return new TemporalWorkerMonitor({
    serviceName: 'dvt-temporal-worker',
    activitySlots: createEnv().DVT_TEMPORAL_ACTIVITY_SLOTS,
    logger: { info() {}, error() {} },
    enabledCapabilities: [],
  });
}

export function createEnv(): ReturnType<typeof loadEnv> {
  return loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://localhost/dvt',
    TEMPORAL_ADDRESS: 'temporal:7233',
    TEMPORAL_NAMESPACE: 'default',
    TEMPORAL_TASK_QUEUE: 'dvt-temporal',
    DVT_DBT_WORKDIR_ROOT: '/tmp/dvt',
  });
}
