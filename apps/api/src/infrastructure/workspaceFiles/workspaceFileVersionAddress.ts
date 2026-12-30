/** Resolve virtual native paths and physical files to disjoint Git references. */
import { createHash } from 'node:crypto';
import path from 'node:path';

import { isNativeVersionPath } from '../../application/ports/workspaceFileHistory.js';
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

export function workspaceFileVersionAddress(
  root: string,
  scope: WorkspaceStorageScope,
  requestPath: string
): FileVersionAddress {
  const { workspacePath } = resolveWorkspaceFileStoragePath(root, scope, requestPath);
  const git = new LocalWorkspaceFileVersionGit(
    path.resolve(root, 'versions', `${buildWorkspaceScopeStorageKey(scope)}.git`)
  );
  if (isNativeVersionPath(workspacePath)) {
    if (workspacePath !== requestPath) throw new InvalidWorkspacePathError(requestPath);
    return { git, ref: 'refs/heads/raven', workspacePath };
  }
  const pathDigest = createHash('sha256').update(workspacePath, 'utf8').digest('hex');
  return { git, ref: `refs/heads/files/${pathDigest}`, workspacePath };
}
