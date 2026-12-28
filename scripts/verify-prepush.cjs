#!/usr/bin/env node
/**
 * Owned concern: parse pre-push invocation, await validation and authorize success receipts.
 * @baseline ADR-0053: validation evidence must retain complete input identity.
 * @decision Delegate plan construction, bounded execution and receipt identity to their owners.
 * @consequence Only completed validation can write reusable success evidence.
 * @version 1.0.0
 */
{
  const path = require('node:path');

  const { execFileSync } = require('node:child_process');
  const { resolvePrepushTarget } = require('./lib/prepush-target.cjs');

  const repoRoot = path.resolve(__dirname, '..');

  function listPrepushChangedFiles(options = {}) {
    const { listLocalChangedFiles } = require('./git-local-changes.cjs');
    return listLocalChangedFiles({
      ...options,
      repoRootPath: options.repoRootPath || repoRoot,
      diffFilter: 'ACMRD',
    });
  }

  function executePrepushPlan(plan, options = {}) {
    const { executeCommandPlan } = require('./lib/local-validation-executor.cjs');
    return executeCommandPlan(plan, {
      ...options,
      label: 'verify:prepush',
      throwOnError: true,
    });
  }

  function parseArgs(argv) {
    return {
      dryRun: argv.includes('--dry-run') || argv.includes('--plan'),
      full: argv.includes('--full'),
      hook: argv.includes('--hook'),
    };
  }

  function printPrepushPlan(changedFiles, scope, plan) {
    const { commandLabel } = require('./lib/local-validation-plan-values.cjs');
    console.log('[verify:prepush] Local push readiness; hosted merge acceptance remains required.');
    console.log('[verify:prepush] changed files:');
    if (changedFiles.length === 0) {
      console.log('- none');
    } else {
      for (const filePath of changedFiles) {
        console.log(`- ${filePath}`);
      }
    }

    console.log('[verify:prepush] scope:');
    for (const [key, value] of Object.entries(scope)) {
      console.log(`- ${key}: ${value}`);
    }

    console.log('[verify:prepush] planned steps:');
    for (const step of plan) {
      console.log(`- ${step.id}: ${commandLabel(step)}`);
    }
  }

  async function runReleaseReadiness(argv, options = {}) {
    const { buildPrepushPlan, classifyPrepushScope } = require('./local-validation-plan.cjs');
    const {
      buildPrepushStamp,
      isPrepushStampValid,
      readPrepushStamp,
      writePrepushStamp,
    } = require('./lib/prepush-validation-stamp.cjs');
    const args = parseArgs(argv);
    const root = options.repoRootPath || repoRoot;
    const changedFiles =
      options.changedFiles || listPrepushChangedFiles({ ...options, repoRootPath: root });
    const scope = classifyPrepushScope(changedFiles, { full: args.full });
    const plan = buildPrepushPlan(changedFiles, { full: args.full });
    const expectedStamp = buildPrepushStamp(changedFiles, {
      full: args.full,
      repoRootPath: root,
      stateFingerprint: options.stateFingerprint,
      validationFingerprint: options.validationFingerprint,
    });
    const {
      readPrepushStamp: readStamp = readPrepushStamp,
      writePrepushStamp: writeStamp = writePrepushStamp,
      executePrepushPlan: executePlan = executePrepushPlan,
      printPrepushPlan: printPlan = printPrepushPlan,
    } = options;

    printPlan(changedFiles, scope, plan);
    if (isPrepushStampValid(readStamp({ repoRootPath: root }), expectedStamp)) {
      const source = args.hook ? 'pre-push validation' : 'validation';
      console.log(
        `[verify:prepush] matching successful ${source} stamp found; skipping duplicate run.`
      );
      return 0;
    }
    if (!args.dryRun) {
      await executePlan(plan, {
        repoRootPath: root,
        env: { ...process.env, DVT_WEB_VALIDATION_PROGRESS: args.full ? '0' : '1' },
      });
      writeStamp(expectedStamp, { repoRootPath: root });
    }
    return 0;
  }

  function runDevelop(base, head) {
    execFileSync(
      process.execPath,
      [path.join(repoRoot, 'scripts/verify-develop.cjs'), base, head],
      {
        cwd: repoRoot,
        stdio: 'inherit',
      }
    );
  }

  async function main(argv = process.argv.slice(2), options = {}) {
    const target = (options.resolveTarget ?? resolvePrepushTarget)(argv);
    if (!target) return 0;
    if (target === 'main') {
      // The release plan and its receipt must cover the whole promotion frontier.
      process.env.GIT_BASE = 'refs/remotes/origin/main';
      delete process.env.GIT_HEAD;
      return runReleaseReadiness(argv, options);
    }
    const base = 'refs/remotes/origin/develop';
    console.log('[verify:prepush] develop: diff, changed-file formatting and lint.');
    if (!parseArgs(argv).dryRun) (options.runDevelop ?? runDevelop)(base, 'HEAD');
    return 0;
  }

  if (require.main === module) {
    main().catch((error) => {
      console.error(`[verify:prepush] ${error.message}`);
      process.exitCode =
        Number.isInteger(error.exitCode) && error.exitCode > 0 && error.exitCode <= 255
          ? error.exitCode
          : 1;
    });
  }

  module.exports = {
    executePrepushPlan,
    listPrepushChangedFiles,
    main,
    parseArgs,
    runReleaseReadiness,
  };
}
