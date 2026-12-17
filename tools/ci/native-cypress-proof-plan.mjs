/** Admit and execute exact native Cypress batches with a scoped process environment. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
