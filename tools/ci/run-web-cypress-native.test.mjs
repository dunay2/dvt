/**
 * Owned concern: prove native browser orchestration accepts only complete structured evidence.
 * @baseline GH-3578: CLI success does not exclude skipped or omitted browser tests.
 * @decision Reuse exact result validation and inject only process/module boundaries.
 * @consequence Tests prove cleanup and environment restoration without booting a browser.
 * @version 1.0.0
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { EventEmitter, getEventListeners, once } from 'node:events';
import path from 'node:path';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { executeCommandPlan } from '../../scripts/lib/local-validation-executor.cjs';

import {
  buildSpawnOptions,
  parseCypressRunnerArgs,
  runWebCypressNative,
} from './run-web-cypress-native.mjs';
import { createCypressProcessEnv, runCypressProof } from './native-cypress-proof-plan.mjs';
import {
  spawnLiveProofProcess,
  terminateLiveProofProcess,
} from '../../scripts/live-proof-process.cjs';

test('native Cypress runner removes ELECTRON_RUN_AS_NODE before spawning Cypress', () => {
  const source = Object.freeze({
    ELECTRON_RUN_AS_NODE: '1',
    PATH: 'C:/example',
  });
  const env = createCypressProcessEnv(source);

  assert.equal(env.ELECTRON_RUN_AS_NODE, undefined);
  assert.equal(env.PATH, 'C:/example');
  assert.equal(source.ELECTRON_RUN_AS_NODE, '1');
  for (const kind of ['screenshots', 'downloads', 'videos']) {
    assert.equal(
      env[`CYPRESS_${kind.toUpperCase()}_FOLDER`],
      path.resolve('.dvt/evidence/selected-closure', kind)
    );
  }
  assert.equal(
    createCypressProcessEnv({ CYPRESS_SCREENSHOTS_FOLDER: 'custom' }).CYPRESS_SCREENSHOTS_FOLDER,
    'custom'
  );
});

test('native Cypress runner forwards spec args to Cypress run', () => {
  const parsed = parseCypressRunnerArgs([
    '--spec',
    'cypress/e2e/canvas/canvas-draft-access-posture.cy.ts',
  ]);

  assert.deepEqual(parsed, {
    mode: 'run',
    extraArgs: ['--spec', 'cypress/e2e/canvas/canvas-draft-access-posture.cy.ts'],
  });

  assert.deepEqual(parseCypressRunnerArgs(['--', ...parsed.extraArgs]), parsed);
});

test('native Cypress runner supports interactive open without claiming test evidence', async () => {
  const fixture = runnerFixture();
  const code = await runWebCypressNative(
    { argv: ['open', '--browser', 'chrome'], platform: 'linux' },
    fixture.deps
  );
  assert.equal(code, 0);
  assert.deepEqual(fixture.events, [
    'build',
    'build-stop',
    'probe',
    'spawn',
    'ready',
    'open',
    'open-stop',
    'stop',
  ]);
  assert.deepEqual(fixture.commands[1].args, [
    'exec',
    'cypress',
    'open',
    '--config-file',
    'cypress.config.ts',
    '--browser',
    'chrome',
  ]);
  assert.equal(fixture.messages.length, 0);
});

const specs = [
  'cypress/e2e/canvas/canvas-model-session.cy.ts',
  'cypress/e2e/canvas/canvas-draft-access-posture.cy.ts',
];
const proof = (completed = specs) => ({
  totalTests: completed.length,
  totalPassed: completed.length,
  totalFailed: 0,
  totalPending: 0,
  totalSkipped: 0,
  runs: completed.map((relative) => ({
    spec: { relative },
    error: null,
    stats: { tests: 1, passes: 1, failures: 0, pending: 0, skipped: 0 },
    tests: [{ state: 'passed' }],
  })),
  config: { env: { token: 'must-not-escape' } },
});

function runnerFixture(parsedOptions = { spec: specs.join(',') }, execute = async () => proof()) {
  const events = [],
    commands = [],
    messages = [];
  const lifecycle = deferred();
  const preview = { child: {}, completion: lifecycle.promise };
  const build = { child: {}, completion: Promise.resolve({ code: 0, signal: null }) };
  const open = { child: {}, completion: Promise.resolve({ code: 0, signal: null }) };
  const deps = {
    cypress: {
      cli: {
        parseRunArguments: async (args) => {
          events.push('parse');
          assert.deepEqual(args.slice(0, 2), ['cypress', 'run']);
          return typeof parsedOptions === 'function' ? parsedOptions(args) : parsedOptions;
        },
      },
      run: async (options) => {
        events.push('run');
        return execute(options);
      },
    },
    isPreviewReachable: async () => {
      events.push('probe');
      return false;
    },
    spawnLiveProofProcess: (name, command, args, options) => {
      if (name === 'native-web-preview') {
        events.push('spawn');
        return preview;
      }
      commands.push({ command, args, options });
      events.push(name === 'native-web-build' ? 'build' : 'open');
      return name === 'native-web-build' ? build : open;
    },
    waitForPreview: async () => {
      events.push('ready');
    },
    terminateLiveProofProcess: (child) => {
      assert.ok([build, open, preview].includes(child));
      events.push(child === build ? 'build-stop' : child === open ? 'open-stop' : 'stop');
    },
    log: (message) => messages.push(message),
  };
  return { deps, events, commands, messages, lifecycle, preview, build, open };
}

test('native run validates a complete literal batch independently of caller cwd and always cleans preview', async () => {
  const originalCwd = process.cwd();
  const webDir = path.resolve('apps/web');
  const parsed = {
    spec: specs.join(','),
    browser: 'chrome',
    headed: true,
    config: 'video=false,screenshotsFolder=custom',
  };
  try {
    for (const cwd of [originalCwd, webDir]) {
      process.chdir(cwd);
      const fixture = runnerFixture(parsed, async (options) => {
        assert.equal(options.project, webDir);
        assert.equal(options.configFile, path.join(webDir, 'cypress.config.ts'));
        assert.equal(options.config, parsed.config, 'explicit config is not replaced');
        assert.equal(options.browser, 'chrome');
        assert.equal(options.headed, true);
        assert.equal(options.spec, specs.map((spec) => path.resolve(webDir, spec)).join(','));
        return proof();
      });
      assert.equal(
        await runWebCypressNative({ argv: ['run', '--spec', parsed.spec] }, fixture.deps),
        0
      );
      assert.deepEqual(fixture.events, [
        'parse',
        'build',
        'build-stop',
        'probe',
        'spawn',
        'ready',
        'run',
        'stop',
      ]);
      assert.match(fixture.messages[0], /2 passed/);
      assert.doesNotMatch(JSON.stringify(fixture.messages), /must-not-escape|token/);
    }
  } finally {
    process.chdir(originalCwd);
  }
});

const parseBatchSpecs = (args) => ({ spec: args[args.indexOf('--spec') + 1] });

function controlledFixture() {
  const fixture = runnerFixture(parseBatchSpecs);
  const { spawnLiveProofProcess, terminateLiveProofProcess } = fixture.deps;
  const workers = [];
  const started = [deferred(), deferred(), deferred()];
  const files = [...specs, 'cypress/e2e/canvas/third.cy.ts'];
  const argv = ['--browser', 'chrome', ...files.flatMap((file) => ['--spec-batch', file])];
  fixture.deps.spawnLiveProofProcess = (name, command, args, options) => {
    if (name !== 'native-web-controlled-batch')
      return spawnLiveProofProcess(name, command, args, options);
    const finish = deferred();
    const worker = { child: new EventEmitter(), completion: finish.promise, finish, options };
    workers.push(worker);
    started[workers.length - 1].resolve();
    return worker;
  };
  fixture.deps.terminateLiveProofProcess = async (handle) => {
    if (!workers.includes(handle)) return terminateLiveProofProcess(handle);
    fixture.events.push('worker-stop');
  };
  const run = runWebCypressNative({ argv, platform: 'win32' }, fixture.deps);
  return { ...fixture, files, workers, started, run };
}

test('Windows controlled batches overlap in isolated children and return ordered evidence', async () => {
  const { workers, started, run, messages, files, events } = controlledFixture();
  await Promise.race([started[1].promise, run]);
  assert.equal(workers.length, 2);
  const folders = workers.map(({ options }) => options.env.CYPRESS_SCREENSHOTS_FOLDER);
  assert.equal(new Set(folders).size, 2);
  assert.ok(folders.every((folder) => folder.includes('selected-closure')));
  const complete = (index) => {
    workers[index].child.emit('message', { specs: [files[index]], tests: 1, passed: 1 });
    workers[index].finish.resolve({ code: 0, signal: null });
  };
  complete(1);
  await started[2].promise;
  complete(2);
  complete(0);
  assert.equal(await run, 0);
  assert.equal(events.filter((event) => event === 'build').length, 1);
  assert.equal(events.filter((event) => event === 'spawn').length, 1);
  assert.deepEqual(events.slice(-2), ['worker-stop', 'stop']);
  assert.equal(messages.length, files.length);
  files.forEach((file, index) => assert.ok(messages[index].includes(file)));
});

test('missing controlled evidence retires both children before preview cleanup', async () => {
  const { workers, started, run, messages, events } = controlledFixture();
  await Promise.race([started[1].promise, run]);
  assert.equal(workers.length, 2);
  workers[0].finish.resolve({ code: 0, signal: null });
  await assert.rejects(run, /controlled batch evidence/);
  assert.equal(workers.length, 2);
  assert.deepEqual(events.slice(-3), ['worker-stop', 'worker-stop', 'stop']);
  assert.deepEqual(messages, []);
});

test('a lost preview cancels active controlled children and prevents new batches', async () => {
  const { workers, started, run, messages, events, lifecycle } = controlledFixture();
  await Promise.race([started[1].promise, run]);
  lifecycle.resolve({ code: 0, signal: null });
  await assert.rejects(run, /Native preview exited before completion/);
  assert.equal(workers.length, 2);
  assert.deepEqual(events.slice(-3), ['worker-stop', 'worker-stop', 'stop']);
  assert.deepEqual(messages, []);
});

test('a controlled child cannot credit another batch or send a second receipt', async () => {
  for (const duplicate of [true, false]) {
    const { workers, started, run, messages, files } = controlledFixture();
    await Promise.race([started[1].promise, run]);
    const receipt = { specs: [files[duplicate ? 0 : 1]], tests: 1, passed: 1 };
    workers[0].child.emit('message', receipt);
    if (duplicate) workers[0].child.emit('message', receipt);
    workers[0].finish.resolve({ code: 0, signal: null });
    await assert.rejects(run, /controlled batch evidence/);
    assert.equal(workers.length, 2);
    assert.deepEqual(messages, []);
  }
});

test('native run shares one build and preview across sequential disjoint batches', async () => {
  const completed = [];
  const fixture = runnerFixture(parseBatchSpecs, async (options) => {
    const spec = specs[completed.length];
    assert.equal(options.spec, path.resolve('apps/web', spec));
    completed.push(spec);
    return proof([spec]);
  });
  const argv = specs.flatMap((spec) => ['--spec-batch', spec]);

  assert.equal(await runWebCypressNative({ argv }, fixture.deps), 0);
  assert.deepEqual(completed, specs);
  assert.deepEqual(fixture.events, [
    'parse',
    'parse',
    'build',
    'build-stop',
    'probe',
    'spawn',
    'ready',
    'run',
    'run',
    'stop',
  ]);
  assert.equal(fixture.messages.length, 2);
  assert.ok(fixture.messages.every((message) => message.includes('1 passed')));
});

test('native run rejects overlapping batches before creating a preview', async () => {
  const fixture = runnerFixture(parseBatchSpecs);
  const argv = ['--spec-batch', specs[0], '--spec-batch', specs.join(',')];
  await assert.rejects(runWebCypressNative({ argv }, fixture.deps), /only one batch/);
  assert.deepEqual(fixture.events, ['parse', 'parse']);
});

test('Windows native runs bound each browser invocation and reuse one preview', async () => {
  const requested = Array.from({ length: 10 }, (_, index) => `cypress/e2e/proof-${index}.cy.ts`);
  const argv = ['--spec', requested.join(',')];
  for (const [platform, expected] of [
    ['win32', [8, 2]],
    ['linux', [10]],
  ]) {
    const batches = [];
    const fixture = runnerFixture(parseBatchSpecs, async ({ spec }) => {
      const batch = spec
        .split(',')
        .map((file) => path.relative('apps/web', file).replaceAll('\\', '/'));
      batches.push(batch);
      return proof(batch);
    });

    assert.equal(await runWebCypressNative({ argv, platform }, fixture.deps), 0);
    assert.deepEqual(
      batches.map((batch) => batch.length),
      expected
    );
    assert.deepEqual(batches.flat(), requested);
    assert.equal(fixture.events.filter((event) => event === 'spawn').length, 1);
    assert.equal(fixture.events.at(-1), 'stop');
  }
});

test('native run stops the owned preview when a batch fails and never runs the next one', async () => {
  const fixture = runnerFixture(parseBatchSpecs, async () => {
    throw new Error('incomplete evidence');
  });
  const argv = specs.flatMap((spec) => ['--spec-batch', spec]);
  await assert.rejects(
    runWebCypressNative({ argv }, fixture.deps),
    /Cypress native execution failed/
  );
  assert.equal(fixture.events.filter((event) => event === 'run').length, 1);
  assert.equal(fixture.events.at(-1), 'stop');
  assert.deepEqual(fixture.messages, []);
});

test('native run rejects malformed or missing spec selection before build or browser', async () => {
  for (const value of [
    undefined,
    '',
    `${specs[0]},${specs[0]}`,
    `${specs[0]},`,
    'cypress/e2e/**/*.cy.ts',
  ]) {
    const fixture = runnerFixture({ spec: value });
    await assert.rejects(runWebCypressNative({ argv: [] }, fixture.deps), /literal Cypress spec/);
    assert.deepEqual(fixture.events, ['parse']);
  }
  const fixture = runnerFixture();
  fixture.deps.cypress.cli.parseRunArguments = async () => {
    throw new Error('unknown option secret');
  };
  await assert.rejects(
    runWebCypressNative({ argv: ['--unknown'] }, fixture.deps),
    /^Error: Cypress native arguments are invalid$/
  );
  assert.equal(fixture.commands.length, 0);
});

test('native run rejects incomplete evidence and cleans preview on module or readiness failure', async () => {
  for (const failure of ['result', 'execution', 'readiness']) {
    const fixture = runnerFixture();
    if (failure === 'result')
      fixture.deps.cypress.run = async () => ({ ...proof(), totalSkipped: 1 });
    if (failure === 'execution')
      fixture.deps.cypress.run = async () => {
        throw new Error('secret');
      };
    if (failure === 'readiness')
      fixture.deps.waitForPreview = async () => {
        throw new Error('not ready');
      };
    await assert.rejects(
      runWebCypressNative({ argv: ['--spec', specs.join(',')] }, fixture.deps),
      failure === 'result'
        ? /Cypress proof/
        : failure === 'execution'
          ? /^Error: Cypress native execution failed$/
          : /not ready/
    );
    assert.equal(fixture.events.at(-1), 'stop');
    assert.equal(fixture.messages.length, 0);
  }
});

const evidenceEnvironmentKeys = [
  'ELECTRON_RUN_AS_NODE',
  'CYPRESS_SCREENSHOTS_FOLDER',
  'CYPRESS_DOWNLOADS_FOLDER',
  'CYPRESS_VIDEOS_FOLDER',
];

function captureEvidenceEnvironment() {
  return Object.fromEntries(evidenceEnvironmentKeys.map((key) => [key, process.env[key]]));
}

function controlledEvidenceEnvironment(t, downloads) {
  const original = captureEvidenceEnvironment();
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.ELECTRON_RUN_AS_NODE = '1';
  delete process.env.CYPRESS_SCREENSHOTS_FOLDER;
  process.env.CYPRESS_DOWNLOADS_FOLDER = downloads;
  return captureEvidenceEnvironment();
}

for (const outcome of ['pass', 'skip', 'throw']) {
  test(`native module restores scoped environment after ${outcome}`, async (t) => {
    const before = controlledEvidenceEnvironment(t, 'custom-downloads');
    const execute = runCypressProof(
      {
        run: async () => {
          assert.equal(process.env.ELECTRON_RUN_AS_NODE, undefined);
          assert.equal(
            process.env.CYPRESS_SCREENSHOTS_FOLDER,
            path.resolve('.dvt/evidence/selected-closure/screenshots')
          );
          assert.equal(process.env.CYPRESS_DOWNLOADS_FOLDER, 'custom-downloads');
          if (outcome === 'throw') throw new Error('secret');
          return { ...proof(), totalSkipped: outcome === 'skip' ? 1 : 0 };
        },
      },
      {},
      specs
    );
    if (outcome === 'pass') assert.deepEqual(await execute, { specs, tests: 2, passed: 2 });
    else
      await assert.rejects(
        execute,
        outcome === 'skip' ? /Cypress proof/ : /^Error: Cypress native execution failed$/
      );
    assert.deepEqual(captureEvidenceEnvironment(), before);
  });
}

test('native Cypress runner uses a Windows shell for pnpm command shims', () => {
  assert.deepEqual(buildSpawnOptions({ cwd: 'apps/web' }, 'win32'), {
    stdio: 'inherit',
    shell: true,
    cwd: 'apps/web',
  });

  assert.deepEqual(buildSpawnOptions({ cwd: 'apps/web' }, 'linux'), {
    stdio: 'inherit',
    shell: false,
    cwd: 'apps/web',
  });
});

test('native Cypress runner delegates Windows command and preview ownership to the shared process gateway', async () => {
  const fixture = runnerFixture();
  const spawnOwned = fixture.deps.spawnLiveProofProcess;
  fixture.deps.spawnLiveProofProcess = (...call) => {
    const [name, command, args, options, dependencies] = call;
    assert.equal(command, 'pnpm.cmd');
    assert.deepEqual(args, name === 'native-web-build' ? ['build:e2e'] : ['preview:e2e']);
    assert.equal(options.shell, true);
    assert.equal(options.stdio, 'inherit');
    assert.equal(dependencies.platform, 'win32');
    return spawnOwned(name, command, args, options);
  };
  fixture.deps.terminateLiveProofProcess = async (handle, options) => {
    assert.ok([fixture.build, fixture.preview].includes(handle));
    assert.equal(options.platform, 'win32');
  };
  assert.equal(await runWebCypressNative({ platform: 'win32' }, fixture.deps), 0);
});

test('native Cypress runner can be imported when Node does not provide argv[1]', () => {
  const result = spawnSync(
    process.execPath,
    ['-e', "process.argv.splice(1); import('./tools/ci/run-web-cypress-native.mjs')"],
    {
      cwd: process.cwd(),
      encoding: 'utf8',
    }
  );

  assert.equal(result.status, 0, result.stderr);
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

const nextTurn = () => new Promise((resolve) => setImmediate(resolve));

test('native run awaits preview cleanup before resolving or publishing acceptance', async () => {
  const fixture = runnerFixture();
  const cleanup = deferred();
  fixture.deps.terminateLiveProofProcess = (handle) =>
    handle === fixture.preview ? cleanup.promise : undefined;
  let settled = false;
  const result = runWebCypressNative({}, fixture.deps).finally(() => {
    settled = true;
  });
  try {
    await nextTurn();
    assert.equal(settled, false);
    assert.deepEqual(fixture.messages, []);
  } finally {
    cleanup.resolve();
  }
  assert.equal(await result, 0);
  assert.match(fixture.messages[0], /2 passed/);
});

test('native run rejects cleanup failure instead of publishing success', async () => {
  const fixture = runnerFixture();
  const failure = new Error('owned preview remains alive');
  fixture.deps.terminateLiveProofProcess = (handle) =>
    handle === fixture.preview ? { then: (_resolve, reject) => reject(failure) } : undefined;
  await assert.rejects(runWebCypressNative({}, fixture.deps), (error) => error === failure);
  assert.deepEqual(fixture.messages, []);
});

test('native run retains readiness and cleanup failures together', async () => {
  const fixture = runnerFixture();
  const readinessFailure = new Error('preview unavailable');
  const cleanupFailure = new Error('preview cannot be terminated');
  fixture.deps.waitForPreview = async () => {
    throw readinessFailure;
  };
  fixture.deps.terminateLiveProofProcess = (handle) =>
    handle === fixture.preview ? { then: (_resolve, reject) => reject(cleanupFailure) } : undefined;
  await assert.rejects(runWebCypressNative({}, fixture.deps), (error) => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [readinessFailure, cleanupFailure]);
    return true;
  });
  assert.deepEqual(fixture.messages, []);
});

test('native run preserves a sanitized browser failure alongside cleanup failure', async () => {
  const fixture = runnerFixture(undefined, async () => {
    throw new Error('private browser configuration');
  });
  const cleanupFailure = new Error('preview cleanup failed');
  fixture.deps.terminateLiveProofProcess = async (handle) => {
    if (handle === fixture.preview) throw cleanupFailure;
  };
  await assert.rejects(runWebCypressNative({}, fixture.deps), (error) => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.errors[0].message, 'Cypress native execution failed');
    assert.equal(error.errors[1], cleanupFailure);
    return true;
  });
  assert.deepEqual(fixture.messages, []);
});

test('native run observes early preview exit and spawn rejection without waiting for readiness', async () => {
  for (const event of ['exit', 'error']) {
    const fixture = runnerFixture();
    let readinessSignal;
    fixture.deps.waitForPreview = async (_url, { signal }) => {
      readinessSignal = signal;
      await new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      );
    };
    const failure = new Error('preview executable unavailable');
    const result = runWebCypressNative({}, fixture.deps);
    const assertion = assert.rejects(
      result,
      event === 'error' ? (error) => error === failure : /Native preview exited.*exit 1/
    );
    await nextTurn();
    if (event === 'error') fixture.lifecycle.reject(failure);
    else fixture.lifecycle.resolve({ code: 1, signal: null });
    await assertion;
    assert.equal(readinessSignal.aborted, true);
    assert.equal(fixture.events.at(-1), 'stop');
    assert.deepEqual(fixture.messages, []);
  }
});

test('native run never cleans an unowned preview after build failure', async () => {
  const fixture = runnerFixture();
  fixture.build.completion = Promise.resolve({ code: 17, signal: null });
  assert.equal(await runWebCypressNative({}, fixture.deps), 17);
  assert.equal(fixture.events.includes('stop'), false);
  assert.deepEqual(fixture.messages, []);
});

test('native run never cleans a stale preview', async () => {
  const fixture = runnerFixture();
  fixture.deps.isPreviewReachable = async () => true;
  await assert.rejects(runWebCypressNative({}, fixture.deps), /already responds/);
  assert.equal(fixture.events.includes('stop'), false);
  assert.deepEqual(fixture.messages, []);
});

test('native run never cleans a preview when its spawn fails synchronously', async () => {
  const fixture = runnerFixture();
  const failure = new Error('spawn failed synchronously');
  const spawnOwned = fixture.deps.spawnLiveProofProcess;
  fixture.deps.spawnLiveProofProcess = (name, ...args) => {
    if (name === 'native-web-preview') throw failure;
    return spawnOwned(name, ...args);
  };
  await assert.rejects(runWebCypressNative({}, fixture.deps), (error) => error === failure);
  assert.equal(fixture.events.includes('stop'), false);
  assert.deepEqual(fixture.messages, []);
});

test('native run cancellation retires owned preview and cannot publish late browser acceptance', async () => {
  for (const phase of ['readiness', 'browser']) {
    const pending = deferred();
    const fixture = runnerFixture(undefined, () => pending.promise);
    if (phase === 'readiness') fixture.deps.waitForPreview = () => pending.promise;
    const controller = new AbortController();
    const failure = new Error(`interrupted during ${phase}`);
    const result = runWebCypressNative({ signal: controller.signal }, fixture.deps);
    const assertion = assert.rejects(result, (error) => error === failure);
    await nextTurn();
    controller.abort(failure);
    await assertion;
    assert.equal(fixture.events.at(-1), 'stop');
    assert.equal(fixture.events.filter((event) => event === 'stop').length, 1);
    assert.deepEqual(fixture.messages, []);
    pending.resolve(proof());
    await nextTurn();
    assert.deepEqual(fixture.messages, []);
    if (phase === 'readiness') assert.equal(fixture.events.includes('run'), false);
  }
});

test('native browser cooperates with an inherited deadline without accepting a late result', async (t) => {
  let now = 1000;
  let expire;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
    assert.equal(delay, 10);
    expire = callback;
  });
  const pending = deferred();
  const fixture = runnerFixture(undefined, () => pending.promise);
  const run = runWebCypressNative({ env: { DVT_VALIDATION_DEADLINE_MS: '1010' } }, fixture.deps);
  const rejected = assert.rejects(run, { exitCode: 124 });
  await nextTurn();
  assert.ok(fixture.events.includes('run'));
  now += 10;
  expire();
  await rejected;
  assert.equal(fixture.events.at(-1), 'stop');
  pending.resolve(proof());
  await nextTurn();
  assert.deepEqual(fixture.messages, []);
});

test('native cancellation restores scoped environment immediately and late browser completion cannot overwrite it', async (t) => {
  const before = controlledEvidenceEnvironment(t, 'before-cancellation');
  const pending = deferred();
  const fixture = runnerFixture(undefined, () => pending.promise);
  let browserSignal;
  fixture.deps.waitForPreview = async (_url, { signal }) => {
    browserSignal = signal;
  };
  const controller = new AbortController();
  const reason = new Error('cancel pending browser');
  const result = runWebCypressNative({ signal: controller.signal }, fixture.deps);
  const assertion = assert.rejects(result, (error) => error === reason);
  try {
    await nextTurn();
    assert.equal(process.env.ELECTRON_RUN_AS_NODE, undefined);
    controller.abort(reason);
    await assertion;
    assert.equal(getEventListeners(browserSignal, 'abort').length, 0);
    assert.deepEqual(captureEvidenceEnvironment(), before);
    for (const key of evidenceEnvironmentKeys) process.env[key] = `new-owner:${key}`;
    const after = captureEvidenceEnvironment();
    pending.resolve(proof());
    await nextTurn();
    assert.deepEqual(captureEvidenceEnvironment(), after);
    assert.deepEqual(fixture.messages, []);
  } finally {
    pending.resolve(proof());
    await nextTurn();
  }
});

test('native run rejects interruption received while cleanup is pending and retains cleanup errors', async () => {
  for (const cleanupFails of [false, true]) {
    const fixture = runnerFixture();
    const cleanup = deferred();
    fixture.deps.terminateLiveProofProcess = (handle) =>
      handle === fixture.preview ? cleanup.promise : undefined;
    const controller = new AbortController();
    const interrupted = new Error('interrupted during cleanup');
    const cleanupFailure = new Error('preview still alive');
    const result = runWebCypressNative({ signal: controller.signal }, fixture.deps);
    const assertion = assert.rejects(result, (error) => {
      if (cleanupFails) {
        assert.ok(error instanceof AggregateError);
        assert.deepEqual(error.errors, [interrupted, cleanupFailure]);
      } else assert.equal(error, interrupted);
      return true;
    });
    await nextTurn();
    controller.abort(interrupted);
    if (cleanupFails) cleanup.reject(cleanupFailure);
    else cleanup.resolve();
    await assertion;
    assert.deepEqual(fixture.messages, []);
  }
});

test('native run does not acquire processes after cancellation before build', async () => {
  const fixture = runnerFixture();
  const controller = new AbortController();
  const failure = new Error('cancelled before process ownership');
  controller.abort(failure);
  await assert.rejects(
    runWebCypressNative({ signal: controller.signal }, fixture.deps),
    (error) => error === failure
  );
  assert.deepEqual(fixture.events, ['parse']);
});

for (const phase of ['build', 'open']) {
  for (const failedCleanup of [null, phase, ...(phase === 'open' ? ['preview'] : [])]) {
    test(`native ${phase} retains unsuccessful exit with ${failedCleanup ?? 'successful'} cleanup`, async () => {
      const fixture = runnerFixture();
      const cleanupFailure = new Error(`${phase} cleanup failed after exit 17`);
      fixture[phase].completion = Promise.resolve({ code: 17, signal: null });
      const terminateOwned = fixture.deps.terminateLiveProofProcess;
      fixture.deps.terminateLiveProofProcess = async (handle) => {
        if (handle === fixture[failedCleanup]) throw cleanupFailure;
        terminateOwned(handle);
      };
      const result = runWebCypressNative({ argv: phase === 'open' ? ['open'] : [] }, fixture.deps);
      if (failedCleanup)
        await assert.rejects(result, (error) => {
          assert.ok(error instanceof AggregateError);
          assert.equal(error.errors[0].exitCode, 17);
          assert.match(error.errors[0].message, /exited with code 17/);
          assert.equal(error.errors[1], cleanupFailure);
          return true;
        });
      else assert.equal(await result, 17);
      if (phase === 'open' && failedCleanup !== 'preview')
        assert.equal(fixture.events.at(-1), 'stop');
      assert.deepEqual(fixture.messages, []);
    });
  }

  test(`native cancellation waits for pending ${phase} command cleanup before returning`, async () => {
    for (const cleanupFails of [false, true]) {
      const fixture = runnerFixture();
      const pending = deferred();
      const cleanup = deferred();
      const controller = new AbortController();
      const reason = new Error(`cancel pending ${phase}`);
      const cleanupFailure = new Error(`${phase} cleanup failed`);
      const command = { child: {}, completion: pending.promise };
      const retired = [];
      let cleanupStarted = false;
      let settled = false;
      fixture.deps.spawnLiveProofProcess = (name) => {
        if (name === `native-web-${phase}`) return command;
        if (name === 'native-web-build')
          return { child: {}, completion: Promise.resolve({ code: 0, signal: null }) };
        return fixture.preview;
      };
      fixture.deps.terminateLiveProofProcess = async (handle) => {
        if (handle === command) {
          cleanupStarted = true;
          await cleanup.promise;
        }
        retired.push(handle);
      };
      const result = runWebCypressNative(
        { argv: phase === 'open' ? ['open'] : [], signal: controller.signal },
        fixture.deps
      ).finally(() => {
        settled = true;
      });
      const assertion = assert.rejects(result, (error) => {
        if (cleanupFails) {
          assert.ok(error instanceof AggregateError);
          assert.deepEqual(error.errors, [reason, cleanupFailure]);
        } else assert.equal(error, reason);
        return true;
      });
      try {
        await nextTurn();
        controller.abort(reason);
        await nextTurn();
        assert.equal(cleanupStarted, true, 'pending command enters owned cleanup on cancellation');
        assert.equal(settled, false, 'runner waits for command cleanup before returning');
        assert.equal(
          retired.includes(fixture.preview),
          false,
          'preview remains until open cleanup'
        );
      } finally {
        if (cleanupFails) cleanup.reject(cleanupFailure);
        else cleanup.resolve();
        pending.resolve({ code: 0, signal: null });
        await assertion;
      }
      if (phase === 'open') assert.equal(retired.at(-1), fixture.preview);
      assert.deepEqual(fixture.messages, []);
    }
  });
}

test(
  'native POSIX preview canary retires descendants and releases stdout after the leader exits',
  { skip: process.platform === 'win32', timeout: 15_000 },
  async (t) => {
    const fixture = runnerFixture();
    let handle;
    let closed;
    t.after(async () => {
      if (handle) await terminateLiveProofProcess(handle);
    });
    const spawnOwned = fixture.deps.spawnLiveProofProcess;
    fixture.deps.spawnLiveProofProcess = (name, ...args) => {
      if (name !== 'native-web-preview') return spawnOwned(name, ...args);
      const descendant = `
        process.stdout.write('owned descendant ready\\n');
        process.send('ready');
        setInterval(() => {}, 1000);
      `;
      const leader = `
        const { spawn } = require('node:child_process');
        const child = spawn(process.execPath, ['-e', ${JSON.stringify(descendant)}], {
          stdio: ['ignore', 'inherit', 'inherit', 'ipc']
        });
        child.once('message', () => process.exit(0));
      `;
      handle = spawnLiveProofProcess('native-preview-canary', process.execPath, ['-e', leader], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      handle.child.stdout.resume();
      handle.child.stderr.resume();
      closed = once(handle.child, 'close');
      return handle;
    };
    fixture.deps.waitForPreview = async (_url, { signal }) =>
      new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      );
    fixture.deps.terminateLiveProofProcess = terminateLiveProofProcess;
    await assert.rejects(runWebCypressNative({}, fixture.deps), /Native preview exited.*exit 0/);
    await closed;
    assert.throws(() => process.kill(-handle.child.pid, 0), { code: 'ESRCH' });
    assert.deepEqual(fixture.messages, []);
  }
);

test(
  'native CLI keeps its module child owned until the bounded parent retires the entire tree',
  {
    timeout: 15000,
  },
  async (t) => {
    const root = mkdtempSync(path.join(tmpdir(), 'dvt-native-module-lifetime-'));
    const modulePath = fileURLToPath(new URL('./run-web-cypress-native.mjs', import.meta.url));
    const source = readFileSync(modulePath, 'utf8');
    const cliStart = source.lastIndexOf('\nif (process.argv[1]');
    assert.ok(cliStart > 0, 'exercise the actual CLI completion block');
    const wrapper = path.join(root, 'native-cli-fixture.mjs');
    const processOwnerUrl = new URL('../../scripts/live-proof-process.cjs', import.meta.url).href;
    writeFileSync(
      wrapper,
      [
        `import { runWebCypressNative as runNative } from ${JSON.stringify(pathToFileURL(modulePath).href)};`,
        `import { spawnLiveProofProcess, terminateLiveProofProcess } from ${JSON.stringify(processOwnerUrl)};`,
        `import { spawn } from 'node:child_process';`,
        `import { pathToFileURL } from 'node:url';`,
        `const deps = {`,
        `  cypress: {cli:{parseRunArguments:async()=>({spec:'cypress/e2e/held.cy.ts'})},run:()=>{`,
        `    const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',windowsHide:true});`,
        `    process.send({phase:'module-child',pid:child.pid}); return new Promise(()=>{});`,
        `  }},`,
        `  isPreviewReachable:async()=>false, waitForPreview:async()=>{},`,
        `  spawnLiveProofProcess:(name)=>{`,
        `    const handle=spawnLiveProofProcess(name,process.execPath,['-e',name==='native-web-preview'?'setInterval(()=>{},1000)':''],{stdio:'ignore'});`,
        `    if(name==='native-web-preview') process.send({phase:'preview',pid:handle.child.pid}); return handle;`,
        `  },`,
        `  terminateLiveProofProcess:async(handle)=>{await terminateLiveProofProcess(handle); if(handle.name==='native-web-preview')process.send({phase:'preview-cleaned'});},`,
        `  log:()=>{throw new Error('interrupted proof cannot publish acceptance');},`,
        `};`,
        `const runWebCypressNative=()=>runNative({argv:['--spec','cypress/e2e/held.cy.ts'],env:{...process.env,DVT_VALIDATION_DEADLINE_MS:String(Date.now()+1000)}},deps);`,
        source.slice(cliStart),
      ].join('\n')
    );
    const sentinel = spawnLiveProofProcess(
      'unrelated-sentinel',
      process.execPath,
      ['-e', 'setInterval(()=>{},1000)'],
      { stdio: 'ignore' }
    );
    let wrapperHandle;
    const messages = [];
    t.after(async () => {
      if (wrapperHandle) await terminateLiveProofProcess(wrapperHandle);
      for (const { pid } of messages) {
        if (!pid) continue;
        try {
          process.kill(pid, 'SIGKILL');
        } catch (error) {
          if (error.code !== 'ESRCH') throw error;
        }
      }
      await terminateLiveProofProcess(sentinel);
      rmSync(root, { recursive: true, force: true });
    });
    const receipts = [];
    const status = await executeCommandPlan(
      [{ id: 'native-module', command: process.execPath, args: [wrapper] }],
      {
        shell: false,
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
        stepTimeoutMs: 6000,
        totalTimeoutMs: 10000,
        cleanupTimeoutMs: 1000,
        forceTimeoutMs: 2000,
        spawnProcess: (...args) => {
          wrapperHandle = spawnLiveProofProcess(...args);
          wrapperHandle.child.on('message', (message) => messages.push(message));
          return wrapperHandle;
        },
        onStepResult: (receipt) => receipts.push(receipt),
        log: () => {},
      }
    );
    assert.equal(status, 124);
    assert.ok(
      receipts[0].durationMs >= 6000,
      'the wrapper retains its referenced module child until the parent deadline'
    );
    assert.ok(messages.some(({ phase }) => phase === 'preview-cleaned'));
    const child = messages.find(({ phase }) => phase === 'module-child');
    assert.ok(child?.pid, 'a real module child must have started');
    assert.throws(() => process.kill(child.pid, 0), { code: 'ESRCH' });
    assert.equal(sentinel.child.exitCode, null, 'unrelated process remains alive');
    assert.equal(receipts[0].outcome, 'timed-out');
  }
);

test(
  'native CLI success closes naturally after its referenced child finishes',
  { timeout: 5000 },
  async (t) => {
    const root = mkdtempSync(path.join(tmpdir(), 'dvt-native-cli-success-'));
    const source = readFileSync(new URL('./run-web-cypress-native.mjs', import.meta.url), 'utf8');
    const wrapper = path.join(root, 'success.mjs');
    writeFileSync(
      wrapper,
      [
        `import { spawn } from 'node:child_process';`,
        `import { pathToFileURL } from 'node:url';`,
        `const runWebCypressNative=async()=>{`,
        `  const child=spawn(process.execPath,['-e','setTimeout(()=>{},100)'],{stdio:'ignore',windowsHide:true});`,
        `  child.once('exit',()=>process.send('child-finished')); return 0;`,
        `};`,
        source.slice(source.lastIndexOf('\nif (process.argv[1]')),
      ].join('\n')
    );
    const handle = spawnLiveProofProcess('native-cli-success', process.execPath, [wrapper], {
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    t.after(async () => {
      await terminateLiveProofProcess(handle);
      rmSync(root, { recursive: true, force: true });
    });
    const messages = [];
    handle.child.on('message', (message) => messages.push(message));
    assert.deepEqual(await handle.completion, { code: 0, signal: null });
    assert.deepEqual(messages, ['child-finished']);
  }
);
