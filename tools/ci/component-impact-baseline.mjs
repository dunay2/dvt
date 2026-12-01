/** @ownedConcern Report the existing PR scope and Web evidence for a candidate checkout. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const unique = (values) => [...new Set(values)].sort();

function selectedCapabilities(outputs) {
  const selected = {};
  for (const [name, value] of Object.entries(outputs)) {
    if (!name.endsWith('_scope')) continue;
    const flags = JSON.parse(value);
    selected[name.slice(0, -'_scope'.length)] = Object.keys(flags)
      .filter((key) => flags[key])
      .sort();
  }
  return selected;
}

function summarizeWebPlan(
  { vitestPartitions = [], vitestCommands = [], browserCommands = [] },
  full
) {
  const browserSpecs = unique(browserCommands.flatMap(({ specPaths }) => specPaths));
  if (full) {
    // The full job runs Vitest directly in its workflow, outside the changed-suite planner.
    return {
      vitestWorkflow: '.github/workflows/test.yml#web-frontend-tests',
      vitestPartitions: null,
      vitestFileCount: null,
      vitestSuiteCommands: null,
      browserSpecs,
    };
  }
  return {
    vitestPartitions: vitestPartitions.map(({ group }) => group),
    vitestFileCount: unique(vitestCommands.flatMap((entry) => entry.filePaths ?? [])).length,
    vitestSuiteCommands: unique(vitestCommands.flatMap((entry) => entry.command ?? [])),
    browserSpecs,
  };
}

function readWebPlan(candidate, full) {
  const { repoRootPath, baseRef, headRef, changedFiles } = candidate;
  assert.ok(
    changedFiles.every((path) => !path.startsWith('--')),
    'Unexpected Web planner flag'
  );
  const env = { ...process.env, GIT_BASE: baseRef, GIT_HEAD: headRef };
  delete env.GITHUB_OUTPUT;
  const args = [
    '--import',
    './tools/ci/web-browser-matrix-query.mjs',
    'apps/web/scripts/run-vitest-changed-suites.ts',
    '--plan',
    ...(full ? ['--full'] : []),
    '--files',
    ...changedFiles,
  ];
  const source = execFileSync(process.execPath, args, {
    cwd: repoRootPath,
    env,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  const plan = JSON.parse(source);
  assert.ok(Array.isArray(plan.vitestPartitions) && Array.isArray(plan.vitestCommands));
  assert.ok(Array.isArray(plan.browserCommands));
  return plan;
}

export async function readImpactBaseline(candidate) {
  const { repoRootPath, baseRef, headRef, changedFiles } = candidate;
  const git = (...args) => execFileSync('git', args, { cwd: repoRootPath, encoding: 'utf8' });
  assert.equal(
    git('rev-parse', 'HEAD').trim(),
    headRef,
    'The checkout must match the comparison head SHA'
  );
  const policy = (file) => import(pathToFileURL(resolve(repoRootPath, 'tools/ci', file)).href);
  const { buildChangedScopeContext } = await policy('scope-config.mjs');
  const { buildCiScopeOutputs } = await policy('ci-scope-outputs.mjs');
  const context = await buildChangedScopeContext(changedFiles, {
    baseRef,
    headRef,
    readJsonAtRef: (ref, path) => JSON.parse(git('show', `${ref}:${path}`)),
  });
  const outputs = buildCiScopeOutputs(changedFiles, context);
  const scope = selectedCapabilities(outputs);
  const packages = JSON.parse(outputs.test_matrix).include.flatMap((row) => row.packages);
  const full = scope.test.includes('root_build_sensitive');
  const web = full || scope.test.includes('web');
  return {
    scope,
    workspaces: JSON.parse(outputs.workspace_matrix).include.map(({ pkg }) => pkg),
    packages,
    api: packages.includes('dvt-api'),
    web,
    ...summarizeWebPlan(web ? readWebPlan(candidate, full) : {}, full),
  };
}
