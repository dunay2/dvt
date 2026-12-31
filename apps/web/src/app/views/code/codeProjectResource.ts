/** Resolve selected dbt files within the same fresh, file-authoritative project. */
import type { DbtProjectGraphProjection, DbtSelectedModelAnalysis } from '@dvt/contracts';

import type { FileContent } from '../../ports/workspace';

export function codeFileResourceType(
  file: Pick<FileContent, 'path' | 'language'> | undefined
): 'model' | 'seed' | undefined {
  if (!file) return;
  if (file.path.toLowerCase().endsWith('.csv')) return 'seed';
  if (file.language.toLowerCase() === 'sql') return 'model';
}

export function normalizedRelativePath(path: string | undefined): string | undefined {
  if (!path) return undefined;
  if (path.includes('\0') || path.includes(':')) return undefined;
  const physical = path.replace(/\\/gu, '/');
  if (physical.startsWith('/')) return undefined;
  const segments = physical.split('/');
  if (segments.includes('..')) return undefined;
  return segments.filter((part) => part !== '' && part !== '.').join('/');
}

export function scopedProjectPath(root: string, path: string | undefined): string | undefined {
  const relative = normalizedRelativePath(path);
  return relative ? (root ? `${root}/${relative}` : relative) : undefined;
}

export function currentProjectRoot(
  project: Pick<DbtProjectGraphProjection, 'authorityBinding' | 'projectRevision'>
) {
  const authority = project.authorityBinding.authority;
  if (authority.kind !== 'dbt-project-files') return undefined;
  const root = normalizedRelativePath(authority.projectRoot);
  return root === normalizedRelativePath(project.projectRevision.projectRoot) ? root : undefined;
}

export function resolveCodeSelectedModel(
  project: DbtProjectGraphProjection | undefined,
  path: string | undefined
): string | undefined {
  return resolveCodeProjectResource(project, path, 'model')?.uniqueId;
}

export function resolveCodeProjectResource(
  project: DbtProjectGraphProjection | undefined,
  path: string | undefined,
  resourceType: 'model' | 'seed'
) {
  if (!project || project.freshness !== 'fresh') return undefined;
  const root = currentProjectRoot(project);
  const filePath = normalizedRelativePath(path);
  if (root === undefined || !filePath) return undefined;
  const matches = project.nodes.filter(
    (node) =>
      node.resourceType === resourceType &&
      scopedProjectPath(root, node.originalFilePath) === filePath
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function codeCommandResource(project: DbtProjectGraphProjection, file: FileContent) {
  const type = codeFileResourceType(file);
  if (!type || project.freshness !== 'fresh') return;
  const resource = resolveCodeProjectResource(project, file.path, type);
  const root = currentProjectRoot(project);
  if (type !== 'model' || root === undefined) return resource;
  const path = normalizedRelativePath(file.path);
  const analysis = project.analysisFiles?.find(
    (item) => scopedProjectPath(root, item.originalFilePath) === path
  );
  if (!analysis) return resource;
  if (resource) return;
  return { ...analysis, resourceType: 'analysis' as const };
}

export function matchesSelectedModel(
  analysis: DbtSelectedModelAnalysis,
  selected: string,
  root: string,
  filePath: string
) {
  if (analysis.selectedUniqueId !== selected) return false;
  const matches = analysis.identities.filter(
    (identity) => identity.relationToSelection === 'selected'
  );
  const identity = matches[0];
  if (matches.length !== 1 || identity?.uniqueId !== selected) return false;
  return (
    identity.resourceType === 'model' &&
    scopedProjectPath(root, identity.originalFilePath) === filePath
  );
}
