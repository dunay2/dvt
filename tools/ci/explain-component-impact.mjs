/** Local comparison for ClassifyChangedCiScope; hosted selection remains authoritative. */
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

import { readContractImpactAuthority } from './component-impact-authority.mjs';
import { readImpactBaseline } from './component-impact-baseline.mjs';
import { compareContractImpact } from './component-impact-comparison.mjs';
import { readImpactTestMembership } from './component-impact-test-membership.mjs';
import { observeContractConsumers } from './contract-consumer-observations.mjs';
import { getChangedFiles } from './scope-config.mjs';

export const pilotContract =
  'packages/@dvt/contracts/src/contracts/canvas/TransformSqlProjection.v1.ts';
const adapters = {
  readBaseline: readImpactBaseline,
  observe: observeContractConsumers,
  readAuthority: readContractImpactAuthority,
  readMembership: readImpactTestMembership,
};

function exhaustive(baseline, code, error) {
  const diagnostic =
    typeof error.code === 'string' && /^[A-Z0-9_]{2,40}$/u.test(error.code)
      ? error.code
      : undefined;
  return { baseline, proposed: { mode: 'exhaustive', findings: [{ code, diagnostic }] } };
}

export async function explainSelectedImpact(
  candidate,
  { readBaseline, observe, readAuthority, readMembership } = adapters
) {
  const baseline = await readBaseline(candidate);
  if (!candidate.changedFiles.includes(pilotContract) && !candidate.contractChanged) {
    return { baseline, proposed: { mode: 'retain-baseline' } };
  }
  const observations = [];
  for (const revision of new Set([candidate.baseRef, candidate.headRef])) {
    try {
      observations.push(
        await observe({
          repoRootPath: candidate.repoRootPath,
          revision,
          contractPath: pilotContract,
          packageName: '@dvt/contracts',
        })
      );
    } catch (error) {
      return exhaustive(baseline, 'git-observation-unavailable', error);
    }
  }
  const paths = [
    ...new Set(observations.flatMap(({ consumers }) => consumers.map(({ path }) => path))),
  ];
  let authority;
  try {
    authority = await readAuthority(pilotContract, paths);
  } catch (error) {
    return exhaustive(baseline, 'planning-db-unavailable', error);
  }
  const possibleImports = observations.flatMap(({ uncertainties }) =>
    uncertainties.map(({ path }) => path)
  );
  const testPaths = new Set([
    ...paths,
    ...possibleImports,
    ...authority.providers.flatMap(({ tests }) => tests),
    ...authority.bindings.flatMap(({ tests }) => tests),
  ]);
  let admittedTests;
  try {
    admittedTests = await readMembership({
      repoRootPath: candidate.repoRootPath,
      paths: [...testPaths],
    });
  } catch (error) {
    return exhaustive(baseline, 'test-discovery-unavailable', error);
  }
  return {
    baseline,
    authoritySha256: authority.digest,
    proposed: compareContractImpact({
      contractPath: pilotContract,
      observations,
      authority,
      candidatePaths: candidate.candidatePaths,
      admittedTests,
    }),
  };
}

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trimEnd();
const resolveCommit = (ref) => git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}');
const tree = (ref) =>
  new Set(git('ls-tree', '-r', '--name-only', '-z', ref).split('\0').filter(Boolean));

function validateScenario(files, candidatePaths, baseRef) {
  const basePaths = tree(baseRef);
  if (files.some((path) => !candidatePaths.has(path) && !basePaths.has(path))) {
    throw new Error('Each scenario file must be present in at least one selected revision.');
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      base: { type: 'string', default: 'origin/main' },
      head: { type: 'string', default: 'HEAD' },
      file: { type: 'string', multiple: true },
    },
  });
  const repoRootPath = git('rev-parse', '--show-toplevel');
  process.chdir(repoRootPath);
  const baseRef = resolveCommit(values.base);
  const headRef = resolveCommit(values.head);
  if (resolveCommit('HEAD') !== headRef || git('status', '--porcelain')) {
    throw new Error('Use a clean checkout at the selected head to compare its routing policy.');
  }
  const candidatePaths = tree(headRef);
  const changedFiles = values.file ?? (await getChangedFiles(baseRef, headRef));
  if (values.file) validateScenario(changedFiles, candidatePaths, baseRef);
  const contractChanged =
    !values.file && Boolean(git('diff', '--name-only', baseRef, headRef, '--', pilotContract));
  const report = await explainSelectedImpact({
    repoRootPath,
    baseRef,
    headRef,
    candidatePaths,
    changedFiles,
    contractChanged,
  });
  console.log(
    JSON.stringify(
      {
        kind: values.file ? 'scenario' : 'committed-diff',
        baseRef,
        headRef,
        changedFiles,
        ...report,
      },
      null,
      2
    )
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
