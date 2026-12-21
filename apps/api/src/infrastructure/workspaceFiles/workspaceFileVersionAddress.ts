/** Resolve virtual native paths and physical files to disjoint Git references. */
import { createHash } from 'node:crypto';
import path from 'node:path';

import {
  isNativeVersionPath,
  type WorkspaceVersionScope,
} from '../../application/ports/workspaceFileHistory.js';
import { InvalidWorkspacePathError } from '../../application/ports/workspaceFiles.js';

import type { FileVersionAddress } from './commitWorkspaceFileBlob.js';
import { dbtProjectGitAddress } from './dbtProjectGitAddress.js';
import { LocalWorkspaceFileVersionGit } from './LocalWorkspaceFileVersionGit.js';
import {
  buildWorkspaceScopeStorageKey,
  resolveWorkspaceFileStoragePath,
} from './workspaceScopeStoragePath.js';

export function workspaceFileVersionAddress(
  root: string,
  scope: WorkspaceVersionScope,
  requestPath: string
): FileVersionAddress {
  if (scope.dbtProjectRoot !== undefined)
    return dbtProjectGitAddress(root, scope, requestPath, scope.dbtProjectRoot);
  const { workspacePath } = resolveWorkspaceFileStoragePath(root, scope, requestPath);
  const git = new LocalWorkspaceFileVersionGit(
    path.resolve(root, 'versions', `${buildWorkspaceScopeStorageKey(scope)}.git`)
  );
  if (isNativeVersionPath(workspacePath)) {
    if (workspacePath !== requestPath) throw new InvalidWorkspacePathError(requestPath);
    return { git, ref: 'refs/heads/raven', workspacePath, treePath: workspacePath.slice(6) };
  }
  const pathDigest = createHash('sha256').update(workspacePath, 'utf8').digest('hex');
  return { git, ref: `refs/heads/files/${pathDigest}`, workspacePath };
}
