/**
 * Owned concern: adapt changed files into governed Web evidence execution.
 * @baseline GH-3540: one router owns both independent evidence obligations.
 * @decision GH-3578/GH-3656: select phase, capability and shard after validating the complete plan.
 * @consequence Every local or hosted execution projection retains complete path admission.
 * @version 1.0.1
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { WEB_CYPRESS_CATALOG_PATH } from '../cypress.catalog';
import { buildLocalLiveCommands } from '../cypress.commands';
import {
  resolveWebVitestChangedSuitePlan,
  type WebVitestChangedSuitePlan,
} from '../vitest/changedPlan';
import {
  absorbWebVitestCommandPlan,
  type WebVitestChangedCommandPlanEntry,
} from '../vitest/commands';
import { composeWebVitestImpactPlan, isWebVitestImpactFrontier } from '../vitest/impact';
import { WEB_VITEST_TEST_SOURCE_OWNERSHIP_GUARD_PATH } from '../vitest/paths';

import { parseChangedSuiteArgs } from './changed-suite-args';
import { readWebVitestCoverageInventory } from './changed-suite-coverage';
import { selectChangedWebExecution } from './changed-suite-execution-plan';
import {
  readChangedFiles,
  readBrowserCatalogSnapshots,
  readGitComparison,
} from './changed-suite-git';
import { readWebVitestImpactWitness } from './changed-suite-impact';
import { describeWebVitestExecutionPartitions } from './vitest-execution-partitions';
import { resolveWebEvidenceEnvironment } from './web-evidence-environment';

function runCommand(input: { command: string; cwd: string; env?: NodeJS.ProcessEnv }): void {
  const { command, cwd, env = process.env } = input;
  const result = spawnSync(command, {
    cwd,
    shell: true,
    stdio: 'inherit',
    env,
  });

  requireSuccess(result);
}

function requireSuccess(result: { status: number | null; error?: Error }): void {
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function validateVitestFileFilters(filePaths: readonly string[], cwd: string): void {
  if (filePaths.length === 0) {
    throw new Error('Cannot run exact Vitest without file filters.');
  }

  for (const filePath of filePaths) {
    let regular: boolean;
    try {
      regular = statSync(resolve(cwd, filePath)).isFile();
      if (regular) readFileSync(resolve(cwd, filePath));
    } catch {
      // A missing or unreadable exact filter cannot be silently ignored by Vitest.
      regular = false;
    }
    if (!regular)
      throw new Error(`Exact Vitest filter must be a current regular file: ${filePath}`);
  }
}

function runVitestFilesCommand(
  { config, filePaths }: Extract<WebVitestChangedCommandPlanEntry, { kind: 'vitest-files' }>,
  cwd: string
): void {
  const packageDir = dirname(fileURLToPath(import.meta.resolve('vitest/package.json')));
  const entry = resolve(packageDir, 'vitest.mjs');
  const result = spawnSync(process.execPath, [entry, 'run', '--config', config, ...filePaths], {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });

  requireSuccess(result);
}

function validateVitestPlanFilters(
  validation: Readonly<{
    commands: readonly WebVitestChangedCommandPlanEntry[];
    cwd: string;
    required?: boolean;
  }>
): void {
  const { commands, cwd, required = false } = validation;
  if (!required && commands.length === 0) return;
  const filters = new Set<string>([WEB_VITEST_TEST_SOURCE_OWNERSHIP_GUARD_PATH]);
  for (const entry of commands) {
    if (entry.kind === 'vitest-files') entry.filePaths.forEach((file) => filters.add(file));
  }
  validateVitestFileFilters([...filters], cwd);
}

function shouldRunTestDeps(requiresDependencies: boolean): boolean {
  return process.env.CI === 'true' || requiresDependencies;
}

export function resolveRepositoryRoot(scriptPath: string = fileURLToPath(import.meta.url)): string {
  return resolve(dirname(scriptPath), '..', '..', '..');
}

function resolveChangedEvidence(
  args: ReturnType<typeof parseChangedSuiteArgs>,
  { repoRoot, webRoot }: { repoRoot: string; webRoot: string }
): Readonly<{ plan: WebVitestChangedSuitePlan; changedFiles: readonly string[] }> {
  const comparison = args.files.length > 0 ? undefined : readGitComparison(repoRoot);
  const changedFiles =
    args.files.length > 0 ? args.files : readChangedFiles(repoRoot, { env: comparison });
  const catalogChanged = changedFiles.some((path) => {
    const normalized = path.replaceAll('\\', '/').replace(/^\.\//, '');
    return normalized === WEB_CYPRESS_CATALOG_PATH || normalized === 'cypress.catalog.json';
  });
  const baseline = resolveWebVitestChangedSuitePlan(changedFiles, {
    full: args.full,
    catalogSnapshots: catalogChanged
      ? readBrowserCatalogSnapshots(repoRoot, { env: comparison })
      : undefined,
  });
  if (args.phase !== 'browser')
    validateVitestPlanFilters({
      commands: baseline.commandPlan,
      cwd: webRoot,
      required: isWebVitestImpactFrontier(changedFiles, args.full),
    });
  const impactPlan = composeWebVitestImpactPlan(
    baseline,
    changedFiles,
    args.phase === 'browser'
      ? null
      : readWebVitestImpactWitness(changedFiles, { webRoot, full: args.full })
  );
  const plan = {
    ...impactPlan,
    ...absorbWebVitestCommandPlan(
      impactPlan,
      args.phase === 'browser' ? null : readWebVitestCoverageInventory(impactPlan, webRoot)
    ),
  };
  return { plan, changedFiles };
}

function validateBrowserEvidence(
  plan: ReturnType<typeof resolveChangedEvidence>['plan'],
  repoRoot: string
): void {
  for (const path of plan.browserFiles) {
    if (!existsSync(resolve(repoRoot, path))) {
      throw new Error(`Browser evidence requires an existing consumer or helper: ${path}`);
    }
  }
  for (const path of plan.retiredBrowserFiles) {
    if (existsSync(resolve(repoRoot, path))) {
      throw new Error(`Retired browser evidence must remain absent: ${path}`);
    }
  }
}

type WebExecution = ReturnType<typeof selectChangedWebExecution>;

function runWebCommands(input: {
  repoRoot: string;
  webRoot: string;
  commands: WebExecution;
  browserEnv: NodeJS.ProcessEnv;
  resume: boolean;
}): void {
  const { repoRoot, webRoot, commands, browserEnv } = input;
  const steps = [
    ...commands.vitestCommands.map((entry) => ({
      id: JSON.stringify(entry),
      label: entry.kind === 'shell' ? entry.command : entry.config,
      execute: () =>
        entry.kind === 'shell'
          ? runCommand({ command: entry.command, cwd: webRoot })
          : runVitestFilesCommand(entry, webRoot),
    })),
    ...commands.browserCommands.map((entry) => ({
      id: JSON.stringify(entry),
      label:
        entry.capability === 'available' ? `available (${entry.specPaths[0]})` : entry.capability,
      execute: () =>
        runCommand({ command: entry.command, cwd: webRoot, env: { ...browserEnv, ...entry.env } }),
    })),
  ];
  // Exact standalone plans can run before workspace dependencies are built.
  if (!input.resume) {
    for (const step of steps) step.execute();
    return;
  }
  const { openWebValidationProgress } = createRequire(import.meta.url)(
    '../../../scripts/lib/prepush-validation-stamp.cjs'
  ) as {
    openWebValidationProgress: (input: {
      repoRootPath: string;
      env: NodeJS.ProcessEnv;
      plan: string[];
    }) => (step: string, execute: () => void, label: string) => void;
  };
  const run = openWebValidationProgress({
    repoRootPath: repoRoot,
    env: { ...browserEnv, DVT_WEB_VALIDATION_PROGRESS: '1' },
    plan: steps.map((step) => step.id),
  });
  for (const step of steps) run(step.id, step.execute, step.label);
}

function printWebPlan(plan: WebVitestChangedSuitePlan, commands: WebExecution): void {
  const { vitestCommands, browserCommands } = commands;
  const vitestPartitions = describeWebVitestExecutionPartitions(plan.commandPlan);
  process.stdout.write(
    `${JSON.stringify({ ...plan, vitestCommands, browserCommands, vitestPartitions })}\n`
  );
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `vitest_required=${vitestCommands.length > 0}\n` +
        `browser_required=${browserCommands.length > 0}\n` +
        `provider_required=${browserCommands.some((entry) => entry.capability !== 'controlled')}\n`
    );
  }
}

export function main(argv: readonly string[] = process.argv.slice(2), resume = false): void {
  const repoRoot = resolveRepositoryRoot();
  const webRoot = resolve(repoRoot, 'apps/web');
  if (!existsSync(webRoot)) {
    throw new Error(`Unable to resolve web workspace at ${webRoot}.`);
  }

  const args = parseChangedSuiteArgs(argv);
  const { plan, changedFiles } = resolveChangedEvidence(args, { repoRoot, webRoot });
  validateBrowserEvidence(plan, repoRoot);
  const selected = selectChangedWebExecution({ args, plan, changedFiles });
  const localProgress =
    resume &&
    args.phase !== 'browser' &&
    ![process.env.CI, process.env.GITHUB_ACTIONS, process.env.DVT_CI].some(Boolean);
  const commands = localProgress
    ? { ...selected, browserCommands: selected.browserCommands.flatMap(buildLocalLiveCommands) }
    : selected;
  if (args.plan) return printWebPlan(plan, commands);
  const { vitestCommands, browserCommands } = commands;

  validateVitestPlanFilters({ commands: vitestCommands, cwd: webRoot });

  if (args.phase === 'push-readiness') {
    process.stdout.write(
      `[web:test:changed] admitted ${plan.browserCommands.length} complete browser capabilities; ` +
        `retained ${browserCommands.flatMap((entry) => entry.specPaths).length} local browser specs; hosted acceptance required.\n`
    );
  }

  if (vitestCommands.length + browserCommands.length === 0) {
    process.stdout.write('[web:test:changed] no web test obligation selected.\n');
    return;
  }

  const browserEnv = resolveWebEvidenceEnvironment(browserCommands, process.env);
  process.stdout.write(`[web:test:changed] suites=${plan.suites.join(',')}\n`);
  if (vitestCommands.length > 0 && shouldRunTestDeps(plan.requiresDependencies)) {
    runCommand({ command: 'pnpm run test:deps', cwd: webRoot });
  }
  runWebCommands({ repoRoot, webRoot, commands, browserEnv, resume });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Only this CLI owns the checkpoint. Child tools can invoke the planner independently.
  const resume = process.env.DVT_WEB_VALIDATION_PROGRESS === '1';
  delete process.env.DVT_WEB_VALIDATION_PROGRESS;
  main(process.argv.slice(2), resume);
}
