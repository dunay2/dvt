/** Read candidate suite membership without collecting test modules or starting a browser. */
import { statSync } from 'node:fs';
import { matchesGlob, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tsImport } from 'tsx/esm/api';
import { createVitest } from 'vitest/node';

const vitestConfigs = [
  ['apps/api', 'vitest.config.ts'],
  ['apps/api', 'vitest.integration.config.ts'],
  ['packages/@dvt/contracts', 'vitest.config.ts'],
];

function isCurrentFile(repoRootPath, file) {
  const absolute = resolve(repoRootPath, file);
  return (
    relative(repoRootPath, absolute).split(sep).join('/') === file &&
    !file.startsWith('../') &&
    statSync(absolute, { throwIfNoEntry: false })?.isFile()
  );
}

async function vitestMembers(repoRootPath, candidates, [workspace, filename]) {
  const root = resolve(repoRootPath, workspace);
  const paths = candidates.filter((file) => file.startsWith(workspace + '/'));
  if (!paths.length) return [];
  const context = await createVitest({
    root,
    config: resolve(root, filename),
    run: true,
    watch: false,
  });
  try {
    const specifications = await context.globTestSpecifications(
      paths.map((file) => file.slice(workspace.length + 1))
    );
    return specifications.map((spec) => relative(repoRootPath, spec.moduleId).split(sep).join('/'));
  } finally {
    await context.close();
  }
}

const loadWebModule = (root, file) =>
  tsImport(pathToFileURL(resolve(root, 'apps/web', file)).href, import.meta.url);

function matchesAny(file, patterns) {
  return [patterns].flat().some((pattern) => matchesGlob(file, pattern));
}

async function browserMembers(repoRootPath, candidates) {
  if (!candidates.length) return [];
  const [{ WEB_CYPRESS_SPECS }, { default: config }] = await Promise.all([
    loadWebModule(repoRootPath, 'cypress.catalog.ts'),
    loadWebModule(repoRootPath, 'cypress.config.ts'),
  ]);
  const catalog = new Set(Object.values(WEB_CYPRESS_SPECS).flat());
  return candidates.filter((file) => {
    const path = file.slice('apps/web/'.length);
    return (
      catalog.has(file) &&
      matchesAny(path, config.e2e.specPattern) &&
      !matchesAny(path, config.e2e.excludeSpecPattern ?? [])
    );
  });
}

async function webUnitMembers(repoRootPath, candidates) {
  if (!candidates.length) return [];
  const { matchesWebVitestSuite } = await loadWebModule(repoRootPath, 'vitest/coverage.ts');
  return candidates.filter((file) =>
    ['unit', 'presentation', 'architecture'].some((suite) =>
      matchesWebVitestSuite(suite, file.slice('apps/web/'.length))
    )
  );
}

export async function readImpactTestMembership({ repoRootPath, paths }) {
  const current = [...new Set(paths)].filter((file) => isCurrentFile(repoRootPath, file));
  const webFiles = current.filter((file) => file.startsWith('apps/web/'));
  const members = await Promise.all([
    ...vitestConfigs.map((config) => vitestMembers(repoRootPath, current, config)),
    browserMembers(
      repoRootPath,
      webFiles.filter((file) => file.startsWith('apps/web/cypress/'))
    ),
    webUnitMembers(repoRootPath, webFiles),
  ]);
  const discovered = new Set(members.flat());
  return new Set(current.filter((file) => discovered.has(file)));
}
