#!/usr/bin/env node
/**
 * Owned concern: provision the controlled Web preview and require complete Cypress evidence.
 * @baseline GH-3578/GH-3696: complete browser evidence includes retirement of the owned preview.
 * @decision Reuse strict result validation and the existing process-tree lifetime owner.
 * @consequence Acceptance follows awaited cleanup; cancellation and cleanup failures stay visible.
 * @version 1.0.1
 */
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import {
  spawnLiveProofProcess,
  terminateLiveProofProcess,
  createProcessLifetime,
} from '../../scripts/live-proof-process.cjs';
import {
  awaitWithSignal,
  controlledEnvironment,
  createCypressProcessEnv,
  isControlledWindowsPlan,
  readControlledReceipt,
  readNativeCypressProofPlan,
  runNativeCypressProofPlan,
} from './native-cypress-proof-plan.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..', '..');
const defaultWebDir = path.join(repoRoot, 'apps', 'web');
const defaultPreviewUrl = 'http://127.0.0.1:4173';
const require = createRequire(import.meta.url);
export function parseCypressRunnerArgs(argv) {
  if (argv[0] === '--') argv = argv.slice(1);
  const [firstArg, ...remainingArgs] = argv;

  if (firstArg === 'open') {
    return { mode: 'open', extraArgs: remainingArgs };
  }

  if (firstArg === 'run') {
    return { mode: 'run', extraArgs: remainingArgs };
  }

  return { mode: 'run', extraArgs: argv };
}

function resolvePnpmCommand(platform = process.platform) {
  return platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
}

class NativeCommandExitError extends Error {
  constructor(command, exitCode) {
    super(`${command} exited with code ${exitCode}`);
    this.exitCode = exitCode;
  }
}

export function buildSpawnOptions(options = {}, platform = process.platform) {
  return {
    stdio: 'inherit',
    shell: platform === 'win32',
    ...options,
  };
}

async function runOwnedCommand({ name, command, args, spawnOptions }, options, runtime) {
  options.signal?.throwIfAborted();
  const handle = runtime.spawnLiveProofProcess(
    name,
    command,
    args,
    buildSpawnOptions(spawnOptions, options.platform),
    { platform: options.platform }
  );
  return withOwnedProcess(handle, options, runtime, async () => {
    const { code, signal } = await awaitWithSignal(handle.completion, options.signal);
    if (signal) throw new Error(`${command} exited from signal ${signal}`);
    if (code !== 0) throw new NativeCommandExitError(command, code ?? 1);
    return 0;
  });
}

async function waitForPreview(url, options = {}) {
  const timeoutMs = options.timeoutMs ?? 60_000;
  const intervalMs = options.intervalMs ?? 250;
  const deadline = Date.now() + timeoutMs;

  async function checkPreview() {
    if (await isPreviewReachable(url, intervalMs, options.signal)) return;
    if (Date.now() >= deadline) throw new Error(`Timed out waiting for ${url}`);
    await delay(intervalMs, undefined, { signal: options.signal });
    return checkPreview();
  }
  await checkPreview();
}

function isPreviewReachable(url, timeoutMs, signal) {
  return new Promise((resolve, reject) => {
    const request = http.get(url, { signal }, (response) => {
      response.resume();
      resolve(
        response.statusCode !== undefined && response.statusCode >= 200 && response.statusCode < 500
      );
    });

    request.on('error', () => {
      if (signal?.aborted) reject(signal.reason);
      else resolve(false);
    });

    request.setTimeout(timeoutMs, () => {
      request.destroy();
      resolve(false);
    });
  });
}

async function withOwnedPreview(preview, options, runtime, work) {
  const lifetime = new AbortController();
  const signal = options.signal
    ? AbortSignal.any([options.signal, lifetime.signal])
    : lifetime.signal;
  let observing = true;
  void preview.completion.then(
    ({ code, signal: exitSignal }) => {
      if (observing)
        lifetime.abort(
          new Error(`Native preview exited before completion: exit ${code}, signal ${exitSignal}`)
        );
    },
    (error) => {
      if (observing) lifetime.abort(error);
    }
  );
  return withOwnedProcess(preview, options, runtime, async () => {
    try {
      signal.throwIfAborted();
      const result = await work(signal);
      signal.throwIfAborted();
      return result;
    } finally {
      observing = false;
      lifetime.abort();
    }
  });
}

async function settle(work) {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    return { ok: false, error };
  }
}

function requireProcessCleanup(outcome, cleanup) {
  if (cleanup.ok) return;
  if (!outcome.ok) {
    throw new AggregateError(
      [outcome.error, cleanup.error],
      'Native operation and process cleanup failed'
    );
  }
  throw cleanup.error;
}

async function withOwnedProcess(handle, options, runtime, work) {
  const operation = await settle(() => {
    options.signal?.throwIfAborted();
    return work();
  });
  const cleanup = await settle(() =>
    runtime.terminateLiveProofProcess(handle, { platform: options.platform })
  );
  const outcome =
    operation.ok && options.signal?.aborted
      ? { ok: false, error: options.signal.reason }
      : operation;
  requireProcessCleanup(outcome, cleanup);
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
}

export async function runWebCypressNative(options = {}, deps = {}) {
  const lifetime = createProcessLifetime({
    env: options.env,
    signal: options.signal,
    processRef: options.processRef,
  });
  try {
    const result = await runWebCypressNativeOperation(
      { ...options, signal: lifetime.signal, checkDeadline: lifetime.checkDeadline },
      deps
    );
    lifetime.checkDeadline();
    lifetime.signal.throwIfAborted();
    return result;
  } finally {
    lifetime.dispose();
  }
}

async function runWebCypressNativeOperation(options, deps) {
  try {
    return await executeNativeCypress(options, deps);
  } catch (error) {
    if (error instanceof NativeCommandExitError) return error.exitCode;
    throw error;
  }
}

async function executeNativeCypress(options, deps) {
  const runtime = {
    spawnLiveProofProcess,
    terminateLiveProofProcess,
    isPreviewReachable,
    waitForPreview,
    ...deps,
  };
  const webDir = options.webDir ?? defaultWebDir;
  const previewUrl = options.previewUrl ?? defaultPreviewUrl;
  const pnpmCommand = resolvePnpmCommand(options.platform);
  const argv = options.argv ?? process.argv.slice(2);
  const parsed = parseCypressRunnerArgs(argv);
  const { cypress, proofPlan } = await prepareBrowserRun(parsed, deps, webDir, options.platform);

  options.signal?.throwIfAborted();
  await runOwnedCommand(
    {
      name: 'native-web-build',
      command: pnpmCommand,
      args: ['build:e2e'],
      spawnOptions: { cwd: webDir },
    },
    options,
    runtime
  );
  options.signal?.throwIfAborted();

  if (await runtime.isPreviewReachable(previewUrl, 500, options.signal)) {
    throw new Error(
      `Preview URL ${previewUrl} already responds before this runner started. Stop the stale preview process and rerun Cypress.`
    );
  }

  options.signal?.throwIfAborted();
  const preview = runtime.spawnLiveProofProcess(
    'native-web-preview',
    pnpmCommand,
    ['preview:e2e'],
    buildSpawnOptions({ cwd: webDir }, options.platform),
    { platform: options.platform }
  );

  const result = await runInPreview(
    { preview, previewUrl, proofPlan, cypress, webDir, pnpmCommand, parsed },
    options,
    runtime
  );
  options.checkDeadline?.();
  options.signal?.throwIfAborted();
  for (const evidence of result.evidence ?? []) {
    (deps.log ?? console.log)(
      `[web-cypress-native] Cypress proof: ${evidence.passed} passed (${evidence.specs.join(',')})`
    );
  }
  return result.code;
}

async function prepareBrowserRun(parsed, deps, webDir, platform) {
  if (parsed.mode !== 'run') return { cypress: null, proofPlan: null };
  const cypress = deps.cypress ?? require(require.resolve('cypress', { paths: [webDir] }));
  const proofPlan = await readNativeCypressProofPlan(cypress, parsed.extraArgs, platform);
  return { cypress, proofPlan };
}

/** Two independent children consume the admitted plan. Keep the receipt order deterministic. */
async function runControlledBatches(plan, signal, runBatch) {
  const cancellation = new AbortController();
  const shared = AbortSignal.any([signal, cancellation.signal]);
  const evidence = new Array(plan.length);
  let next = 0;
  async function consume() {
    try {
      while (next < plan.length) {
        shared.throwIfAborted();
        const index = next++;
        evidence[index] = await runBatch(plan[index].specs, shared);
      }
    } catch (error) {
      cancellation.abort(error);
      throw error;
    }
  }
  const outcomes = await Promise.allSettled([consume(), consume()]);
  const failures = new Set(
    outcomes.filter((entry) => entry.status === 'rejected').map((entry) => entry.reason)
  );
  if (failures.size > 1) throw new AggregateError(failures, 'Controlled browser cleanup failed');
  shared.throwIfAborted();
  return evidence;
}

function runControlledBatch(specs, webDir, options, runtime) {
  const handle = runtime.spawnLiveProofProcess(
    'native-web-controlled-batch',
    process.execPath,
    [path.join(scriptDir, 'native-cypress-proof-plan.mjs'), specs.join(',')],
    { cwd: webDir, env: controlledEnvironment(), stdio: ['ignore', 'inherit', 'inherit', 'ipc'] },
    { platform: options.platform }
  );
  const receipts = [];
  handle.child.on('message', (message) => receipts.push(message));
  return withOwnedProcess(handle, options, runtime, async () => {
    const exit = await awaitWithSignal(handle.completion, options.signal);
    if (exit.code !== 0 || exit.signal) throw new Error('Controlled batch failed');
    return readControlledReceipt(receipts, specs);
  });
}

function runInPreview(config, options, runtime) {
  const { preview, previewUrl, cypress, proofPlan, webDir, pnpmCommand, parsed } = config;
  return withOwnedPreview(preview, options, runtime, async (signal) => {
    await awaitWithSignal(runtime.waitForPreview(previewUrl, { signal }), signal);
    signal.throwIfAborted();
    if (proofPlan !== null) {
      const evidence = isControlledWindowsPlan(parsed.extraArgs, options.platform)
        ? await runControlledBatches(proofPlan, signal, (specs, childSignal) =>
            runControlledBatch(specs, webDir, { ...options, signal: childSignal }, runtime)
          )
        : await runNativeCypressProofPlan(cypress, proofPlan, webDir, signal);
      return { code: 0, evidence };
    }
    const code = await runOwnedCommand(
      {
        name: 'native-web-open',
        command: pnpmCommand,
        args: [
          'exec',
          'cypress',
          'open',
          '--config-file',
          'cypress.config.ts',
          ...parsed.extraArgs,
        ],
        spawnOptions: { cwd: webDir, env: createCypressProcessEnv() },
      },
      { ...options, signal },
      runtime
    );
    return { code };
  });
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = await runWebCypressNative();
  } catch (error) {
    console.error(error);
    process.exitCode =
      Number.isInteger(error?.exitCode) && error.exitCode > 0 && error.exitCode <= 255
        ? error.exitCode
        : 1;
  }
}
