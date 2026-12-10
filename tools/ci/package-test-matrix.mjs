import images from './container-images.json' with { type: 'json' };
import {
  computeTestPackageMatrix,
  matchesAnyPattern,
  POSTGRES_SQL_READ_PROOF_PATTERNS,
  TEST_PACKAGE_ENTRIES,
} from './scope-config.mjs';

function postgresTestRow(name, command) {
  return {
    name,
    postgresImage: images['postgres-16'].reference,
    packages: ['dvt-api'],
    buildFilters: '--filter=dvt-api',
    command,
  };
}

function sharedPackageRows(packages) {
  const catalog = TEST_PACKAGE_ENTRIES.filter(({ pkg }) => pkg !== 'dvt-api');
  const invalid = packages.find((entry) => entry.command !== `pnpm --filter ${entry.pkg} test`);
  if (invalid) throw new Error(`Unsupported shared package test command: ${invalid.command}`);
  const include = [];
  for (const bucket of [0, 1]) {
    const selected = packages.filter(
      ({ pkg }) => catalog.findIndex((entry) => entry.pkg === pkg) % 2 === bucket
    );
    if (!selected.length) continue;
    const names = selected.map(({ pkg }) => pkg);
    const buildFilters = names.map((name) => `--filter=${name}`).join(' ');
    include.push({
      name: `packages-${bucket + 1}`,
      packages: names,
      buildFilters,
      command: `pnpm --recursive --no-bail --workspace-concurrency=1 --sort --fail-if-no-match ${buildFilters} exec pnpm run test`,
    });
  }
  return include;
}

function groupPackageTests(entries, needsSqlProof = false) {
  const api = entries.find(({ pkg }) => pkg === 'dvt-api');
  const include = sharedPackageRows(entries.filter(({ pkg }) => pkg !== 'dvt-api'));
  if (api) include.unshift(postgresTestRow('api', api.command));
  else if (needsSqlProof)
    include.unshift(
      postgresTestRow(
        'sql-read-proof',
        'pnpm --filter dvt-api test:integration:ci test/integration/sqlReadProof'
      )
    );
  return { anyTests: include.length > 0, include };
}

export function buildTestMatrixOutputs(changedFiles, scopeContext = {}) {
  const { include } = computeTestPackageMatrix(changedFiles, scopeContext);
  const needsSqlProof = changedFiles.some(
    (file) =>
      matchesAnyPattern(file, POSTGRES_SQL_READ_PROOF_PATTERNS) &&
      !/\.(?:test|spec)\.ts$/u.test(file)
  );
  return groupPackageTests(include, needsSqlProof);
}

export function buildNonPullRequestTestMatrixOutputs() {
  return groupPackageTests(TEST_PACKAGE_ENTRIES);
}
