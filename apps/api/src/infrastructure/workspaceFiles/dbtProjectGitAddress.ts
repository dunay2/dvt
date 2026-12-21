/** Resolve only canonical workspace files inside one dbt root to its own managed main branch. */
import { createHash } from 'node:crypto';
import path from 'node:path';

import { WorkspaceRelativeProjectRootSchema } from '@dvt/contracts';

import {
  InvalidWorkspacePathError,
  type WorkspaceStorageScope,
} from '../../application/ports/workspaceFiles.js';

import type { FileVersionAddress } from './commitWorkspaceFileBlob.js';
import { LocalWorkspaceFileVersionGit } from './LocalWorkspaceFileVersionGit.js';
import {
  buildWorkspaceScopeStorageKey,
  resolveWorkspaceFileStoragePath,
} from './workspaceScopeStoragePath.js';

const unsafeSegment = /(?:[\p{Cc}:"<>|?*%\\]|[. ]$|^\.(?:git|dvt)$)/iu;
export function validateDbtGitPath(root: string, scope: WorkspaceStorageScope, file: string): void {
  const { workspacePath } = resolveWorkspaceFileStoragePath(root, scope, file);
  if (workspacePath !== file || file.split('/').some((part) => unsafeSegment.test(part)))
    throw new InvalidWorkspacePathError(file);
}
export function dbtConfigurationRoot(file: string): string {
  if (path.posix.basename(file) !== 'dbt_project.yml') throw new InvalidWorkspacePathError(file);
  return path.posix.dirname(file);
}
export function dbtProjectGitAddress(
  root: string,
  scope: WorkspaceStorageScope,
  file: string,
  projectRoot: string
): FileVersionAddress {
  validateDbtGitPath(root, scope, file);
  const parsed = WorkspaceRelativeProjectRootSchema.safeParse(projectRoot);
  const prefix = projectRoot === '.' ? '' : projectRoot + '/';
  if (!parsed.success || parsed.data !== projectRoot) throw new InvalidWorkspacePathError(file);
  if (!file.startsWith(prefix)) throw new InvalidWorkspacePathError(file);
  const storageKey = buildWorkspaceScopeStorageKey(scope);
  const identity = createHash('sha256')
    .update(storageKey)
    .update(projectRoot, 'utf8')
    .digest('hex');
  const directory = path.resolve(root, 'versions', `dbt-${identity}.git`);
  return {
    git: new LocalWorkspaceFileVersionGit(directory),
    ref: 'refs/heads/main',
    workspacePath: file,
    treePath: file.slice(prefix.length),
  };
}
