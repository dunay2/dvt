/**
 * Owned concern: acquire conservative physical evidence for Web test-support selection.
 * @decision Reuse SourceFacts and TypeScript resolution; keep unresolved behavior as uncertainty.
 * @consequence An isolated guard gets one fresh snapshot, without runtime-query I/O or FS inference.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { relative, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';

import { createImportResolver } from './vitestSuites.testSourceOwnership.resolution.test-support';
import { WEB_VITEST_TEST_SOURCE_OWNERS } from '../../vitest.suites';
import {
  moduleReferences,
  type TestSourceFacts,
} from './vitestSuites.testSourceOwnership.moduleReferences.test-support';

const readFacts: (input: { path: string; content: string }) => TestSourceFacts = createRequire(
  import.meta.url
)('../../../../scripts/lib/source-code-facts.cjs').readSourceCodeFacts;
const webRoot = process.cwd();
const normalized = (value: string) => value.replaceAll('\\', '/');
const code = /\.(?:[cm]?[jt]sx?)$/;
const test = /\.(?:test|spec)\.tsx?$/;
const architecture = /\.architecture\.test\.tsx?$/;
const cohorts = WEB_VITEST_TEST_SOURCE_OWNERS;
const helpers: readonly string[] = cohorts.flatMap((cohort) => [...cohort.helpers]);
const entries: readonly string[] = cohorts.flatMap((cohort) => [...cohort.entries]);
type Sources = ReadonlyMap<string, TestSourceFacts>;

function sourcePaths(directory: string, recursive: boolean): string[] {
  return readdirSync(directory, { recursive, withFileTypes: true }).flatMap((entry) => {
    const source = code.test(entry.name);
    if (!recursive && !source) return [];
    if (entry.isSymbolicLink()) {
      throw new Error('Unproven symbolic source inventory');
    }
    return entry.isFile() && source ? [resolve(entry.parentPath, entry.name)] : [];
  });
}

function acquireSources(): Map<string, TestSourceFacts> {
  const paths = ['src', 'vitest', 'scripts', 'cypress']
    .flatMap((directory) => sourcePaths(resolve(webRoot, directory), true))
    .concat(sourcePaths(webRoot, false));
  return new Map(
    paths.map((path) => [
      normalized(path),
      readFacts({ path, content: readFileSync(path, 'utf8') }),
    ])
  );
}

function closure(graph: ReadonlyMap<string, readonly string[]>, source: string): Set<string> {
  const seen = new Set<string>(),
    pending = [source];
  while (pending.length) {
    const next = pending.pop();
    if (next === undefined || seen.has(next)) continue;
    seen.add(next);
    pending.push(...(graph.get(next) ?? []));
  }
  return seen;
}

function inspectImports(sources: Sources) {
  const seeds = new Set(helpers.map((helper) => normalized(resolve(webRoot, helper))));
  const uncertainties = new Set<string>();
  const runtime = new Map<string, string[]>();
  const conservative = new Map<string, string[]>();

  const internalTarget = createImportResolver(sources, { seeds, uncertainties });
  function collect(file: string, facts: TestSourceFacts) {
    const refs = moduleReferences(facts);
    const edges: string[] = [],
      live: string[] = [];
    if (refs.observation) seeds.add(file);
    if (refs.uncertain) uncertainties.add(file);
    for (const ref of refs.conservative) {
      const target = internalTarget({ file, ref });
      if (!target) continue;
      edges.push(target);
      if (facts.source.isDeclarationFile || ref.includes('?')) continue;
      if (refs.runtime.has(ref)) live.push(target);
    }
    runtime.set(file, live);
    conservative.set(file, edges);
  }

  sources.forEach((facts, file) => collect(file, facts));
  uncertainties.forEach((file) => seeds.add(file));
  return { runtime, conservative, seeds, uncertainties };
}

export function inspectTestSourceEvidence(sources: Sources) {
  const { runtime, conservative, seeds, uncertainties } = inspectImports(sources);
  const roots = [...sources.keys()].filter((file) => test.test(file));
  const observers = roots
    .filter(
      (file) =>
        !architecture.test(file) && [...closure(conservative, file)].some((item) => seeds.has(item))
    )
    .map((file) => normalized(relative(webRoot, file)))
    .sort();
  const owners = new Map(
    helpers.map((helper) => {
      const target = normalized(resolve(webRoot, helper));
      return [
        helper,
        roots
          .filter((root) => closure(runtime, root).has(target))
          .map((root) => normalized(relative(webRoot, root)))
          .sort(),
      ];
    })
  );
  const externalConsumers = [...conservative].flatMap(([importer, edges]) =>
    edges.flatMap((target) => {
      const helper = normalized(relative(webRoot, target));
      return helpers.includes(helper) &&
        ![...helpers, ...entries].includes(normalized(relative(webRoot, importer)))
        ? [{ importer: normalized(relative(webRoot, importer)), helper }]
        : [];
    })
  );
  return {
    observers,
    owners,
    externalConsumers,
    conservative,
    runtime,
    uncertainties: [...uncertainties].map((file) => normalized(relative(webRoot, file))),
  };
}

const started = performance.now();
export const currentTestSourceFacts = acquireSources();
const acquiredMs = performance.now() - started;
const proofAt = performance.now();
export const currentTestSourceEvidence = inspectTestSourceEvidence(currentTestSourceFacts);
console.info(
  '[test-source-ownership]',
  JSON.stringify({
    files: currentTestSourceFacts.size,
    acquiredMs,
    proofMs: performance.now() - proofAt,
    observers: currentTestSourceEvidence.observers,
    uncertaintySeeds: currentTestSourceEvidence.uncertainties,
  })
);
