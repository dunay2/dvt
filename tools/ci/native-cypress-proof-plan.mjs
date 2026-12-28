/** Admit and execute exact native Cypress batches with a scoped process environment. */
import path from 'node:path';
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  partitionCypressProofSpecs,
  validateCypressProofResult,
  validateCypressProofSpecs,
} from '../../scripts/run-selected-closure-cypress.cjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const evidenceEnv = Object.fromEntries(
  ['screenshots', 'downloads', 'videos'].map((kind) => [
    `CYPRESS_${kind.toUpperCase()}_FOLDER`,
    path.join(repoRoot, '.dvt/evidence/selected-closure', kind),
  ])
);

export function createCypressProcessEnv(sourceEnv = process.env) {
  const env = { ...evidenceEnv, ...sourceEnv };
  delete env.ELECTRON_RUN_AS_NODE;
  return env;
}

function nativeCypressArguments(args) {
  const shared = [];
  const batches = [];
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--spec-batch') {
      const specs = args[index + 1];
      if (!specs || specs.startsWith('-'))
        throw new Error('A Cypress batch requires literal specs.');
      batches.push(specs);
      index += 1;
    } else {
      shared.push(argument);
    }
  }
  if (batches.length === 0) return [args];
  if (shared.some((argument) => /^(-s|--spec)(?:=|$)/u.test(argument)))
    throw new Error('Cypress batches and a single spec list cannot be combined.');
  return batches.map((specs) => [...shared, '--spec', specs]);
}

async function readCypressProofOptions(cypress, args) {
  let options;
  try {
    options = await cypress.cli.parseRunArguments(['cypress', 'run', ...args]);
  } catch {
    throw new Error('Cypress native arguments are invalid');
  }
  const specs = validateCypressProofSpecs(options.spec?.split(','));
  return { options, specs };
}

export async function readNativeCypressProofPlan(cypress, args, platform) {
  const plan = await Promise.all(
    nativeCypressArguments(args).map((batch) => readCypressProofOptions(cypress, batch))
  );
  const allSpecs = plan.flatMap(({ specs }) => specs);
  if (new Set(allSpecs).size !== allSpecs.length)
    throw new Error('A native Cypress spec may appear in only one batch.');
  return plan.flatMap(({ options, specs }) =>
    partitionCypressProofSpecs(specs, platform).map((batch) => ({ options, specs: batch }))
  );
}

export async function awaitWithSignal(operation, signal) {
  if (!signal) return operation;
  let onAbort;
  const interrupted = new Promise((_resolve, reject) => {
    onAbort = () => reject(signal.reason);
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([interrupted, operation]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

function applyEnvironment(values) {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

async function executeCypress(cypress, options, signal) {
  signal?.throwIfAborted();
  try {
    return await cypress.run(options);
  } catch {
    // Module exceptions may include credentials.
    throw new Error('Cypress native execution failed');
  }
}

export async function runCypressProof(cypress, options, specs, signal) {
  signal?.throwIfAborted();
  const keys = ['ELECTRON_RUN_AS_NODE', ...Object.keys(evidenceEnv)];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const clean = createCypressProcessEnv();
  try {
    applyEnvironment(Object.fromEntries(keys.map((key) => [key, clean[key]])));
    const execution = Promise.resolve().then(() => executeCypress(cypress, options, signal));
    return validateCypressProofResult(await awaitWithSignal(execution, signal), specs);
  } finally {
    applyEnvironment(previous);
  }
}

export async function runNativeCypressProofPlan(cypress, plan, webDir, signal) {
  const evidence = [];
  for (const proof of plan) {
    const options = {
      ...proof.options,
      project: webDir,
      configFile: path.join(webDir, 'cypress.config.ts'),
      spec: proof.specs.map((spec) => path.resolve(webDir, spec)).join(','),
    };
    evidence.push(await runCypressProof(cypress, options, proof.specs, signal));
  }
  return evidence;
}

export function isControlledWindowsPlan(args, platform = process.platform) {
  if (platform !== 'win32' || args.length !== 8) return false;
  const [browser, name, ...partitions] = args;
  return (
    browser === '--browser' &&
    name === 'chrome' &&
    [0, 2, 4].every((index) => partitions[index] === '--spec-batch')
  );
}

export function controlledEnvironment() {
  const env = createCypressProcessEnv();
  const { randomUuidV4 } = createRequire(import.meta.url)('@dvt/crypto');
  const folder = randomUuidV4();
  for (const key of Object.keys(evidenceEnv)) env[key] = path.join(env[key], folder);
  return env;
}

export function readControlledReceipt(receipts, specs) {
  if (receipts.length !== 1) throw new Error('Invalid controlled batch evidence');
  const [receipt] = receipts;
  if (!Number.isSafeInteger(receipt?.tests) || receipt.tests < specs.length)
    throw new Error('Invalid controlled batch evidence counts');
  if (!isDeepStrictEqual(receipt, { specs, tests: receipt.tests, passed: receipt.tests }))
    throw new Error('Invalid controlled batch evidence identities');
  return receipt;
}

async function runControlledChild() {
  if (!process.send || process.argv.length !== 3) throw new Error('Expected a controlled batch');
  const specs = validateCypressProofSpecs(process.argv[2].split(','));
  if (partitionCypressProofSpecs(specs, 'win32').length !== 1)
    throw new Error('Controlled batch exceeds browser capacity');
  const project = process.cwd();
  const require = createRequire(import.meta.url);
  const cypress = require(require.resolve('cypress', { paths: [project] }));
  const options = {
    browser: 'chrome',
    project,
    configFile: path.join(project, 'cypress.config.ts'),
    spec: specs.map((spec) => path.resolve(project, spec)).join(','),
  };
  process.send(await runCypressProof(cypress, options, specs));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await runControlledChild();
  } catch {
    console.error('Controlled Chrome batch failed');
    process.exitCode = 1;
  }
}
