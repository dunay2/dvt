/**
 * Owned concern: bind each admitted dbt step to a literal selector for its compiled resource.
 * @baseline ADR-0060: dbt project files own execution semantics.
 * @decision Use native manifest FQN, package, filename and resource type to distinguish siblings.
 * @consequence Direct CLI selection preserves versions and names shared by packages or declarations in one file.
 */
import {
  DBT_STEP_SELECTOR_CUSTOM_KEY,
  DbtStepSelectorSchema,
  isExactDbtSeedSelector,
  isExactDbtSourceSelector,
  isExactDbtUnitTestSelector,
  type DbtStepSelector,
  type GenericGraphSourceV1,
} from '@dvt/contracts';

import type {
  DbtNativeAnalysisFile,
  DbtProjectAnalysisResource,
} from '../../ports/dbtProjectAnalysis.js';

type Resource = DbtProjectAnalysisResource | DbtNativeAnalysisFile;

function fileKey(resource: Resource, file: string): string {
  // Native dbt filename and package globs can be case-insensitive on the worker OS.
  return JSON.stringify([
    resource.resourceType,
    resource.packageName.toLowerCase(),
    file.toLowerCase(),
  ]);
}

function indexDbtFiles(resources: readonly Resource[]): Map<string, Resource[]> {
  const index = new Map<string, Resource[]>();
  for (const resource of resources) {
    const file = resource.originalFilePath?.split('/').at(-1);
    if (!file) continue;
    // Native file: selectors match the basename or the basename without its final extension.
    for (const name of new Set([file, file.replace(/\.[^.]+$/u, '')])) {
      const key = fileKey(resource, name);
      const group = index.get(key) ?? [];
      group.push(resource);
      index.set(key, group);
    }
  }
  return index;
}

function matchesVersion(fqn: readonly string[], name: string): boolean {
  return fqn.at(-2) === name || fqn.slice(-2).join('_') === name.split('.').slice(-2).join('_');
}

function overlapsQualifiedName(other: Resource, qualifiedName: string): boolean {
  if (!other.fqn?.length) return true;
  // Native fqn: matches the full or package-less prefix, or a leaf even when it contains dots.
  if (other.fqn.at(-1) === qualifiedName) return true;
  if (other.resourceType === 'model' && matchesVersion(other.fqn, qualifiedName)) return true;
  return [other.fqn, other.fqn.slice(1)].some((parts) => {
    const candidate = parts.join('.');
    return candidate === qualifiedName || candidate.startsWith(qualifiedName + '.');
  });
}

function literalPart(value: string) {
  return value.length > 0 && !/[\s,*?@+[\]]/u.test(value);
}

function hasAmbiguousName(
  resources: readonly Resource[] | undefined,
  id: string,
  name: string
): boolean {
  if (!resources) return true;
  return resources.some((node) => node.uniqueId !== id && overlapsQualifiedName(node, name));
}

function selectorIdentity(resource: Resource, qualifiedName: string): string {
  return resource.resourceType === 'source'
    ? `source:${resource.sourceName}.${resource.name}`
    : `fqn:${qualifiedName}`;
}

function selectResource(
  resource: Resource,
  files: ReadonlyMap<string, Resource[]>
): DbtStepSelector | undefined {
  const { uniqueId, resourceType, packageName, fqn } = resource;
  const file = resource.originalFilePath?.split('/').at(-1);
  if (!file || fqn?.[0] !== packageName) return undefined;
  if (![file, ...fqn].every(literalPart)) return undefined;
  const qualifiedName = fqn.join('.');
  const siblings = files.get(fileKey(resource, file));
  if (hasAmbiguousName(siblings, uniqueId, qualifiedName)) return undefined;
  const identity = selectorIdentity(resource, qualifiedName);
  const selector = `package:${packageName},resource_type:${resourceType},file:${file},${identity}`;
  const parsed = DbtStepSelectorSchema.safeParse({ version: 'v1', uniqueId, selector });
  return parsed.success ? checkedSelector(resourceType, parsed.data) : undefined;
}

function checkedSelector(type: Resource['resourceType'], target: DbtStepSelector) {
  if (type === 'source' && !isExactDbtSourceSelector(target)) return;
  if (type === 'unit_test' && !isExactDbtUnitTestSelector(target)) return;
  if (type === 'seed' && !isExactDbtSeedSelector(target)) return;
  return target;
}

export function exactDbtAnalysisSelector(
  file: DbtNativeAnalysisFile,
  peers: readonly DbtNativeAnalysisFile[]
): string | undefined {
  if (file.fqn.at(-1) !== file.name || file.fqn.length < 2) return;
  return selectResource(file, indexDbtFiles(peers))?.selector;
}

export function compiledDbtStepSelectors(
  resources: readonly DbtProjectAnalysisResource[],
  selectedIds: ReadonlySet<string>
): ReadonlyMap<string, DbtStepSelector> | undefined {
  const files = indexDbtFiles(resources);
  const selectors = new Map<string, DbtStepSelector>();
  for (const resource of resources) {
    if (!selectedIds.has(resource.uniqueId)) continue;
    const target = selectResource(resource, files);
    if (!target) return undefined;
    selectors.set(resource.uniqueId, target);
  }
  return selectors.size === selectedIds.size ? selectors : undefined;
}

export function bindCompiledDbtStepSelectors(
  graph: GenericGraphSourceV1,
  selectors: ReadonlyMap<string, DbtStepSelector>
): GenericGraphSourceV1 {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => ({
      ...node,
      stepTypeConfig: { custom: { [DBT_STEP_SELECTOR_CUSTOM_KEY]: selectors.get(node.nodeId)! } },
    })),
  };
}
