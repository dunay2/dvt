/** Capture just the saved, Git-eligible authored project in an isolated directory. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  InvalidWorkspacePathError,
  WorkspaceFileNotFoundError,
  type WorkspaceStorageScope,
} from '../../application/ports/workspaceFiles.js';
import type { ProjectContentRevision } from '../dbt/dbtProjectContentRevision.js';
import {
  DEFAULT_DBT_PROJECT_SOURCE_LIMITS,
  snapshotDbtProjectSource,
} from '../dbt/dbtProjectSourceSnapshot.js';
import {
  DbtProjectBoundaryError,
  resolveDbtProjectDirectory,
} from '../dbt/dbtProjectWorkspaceBoundary.js';

import { validateDbtGitPath } from './dbtProjectGitAddress.js';
import { MAX_FILE_BYTES } from './workspaceScopeStoragePath.js';

export type DbtGitSource = Readonly<{
  revision: ProjectContentRevision;
  directory: string;
  indexFile: string;
}>;
export type DbtGitRequest = Readonly<{
  root: string;
  scope: WorkspaceStorageScope;
  projectRoot: string;
}>;

function translateSourceFailure(error: unknown, config: string): never {
  if (error instanceof DbtProjectBoundaryError && error.reason === 'not_found')
    throw new WorkspaceFileNotFoundError(config);
  if (error instanceof InvalidWorkspacePathError) throw error;
  if (error instanceof Error && 'code' in error) throw error;
  throw new InvalidWorkspacePathError(config);
}
async function capture(
  { root, scope, projectRoot }: DbtGitRequest,
  directory: string
): Promise<ProjectContentRevision> {
  const config = path.posix.join(projectRoot, 'dbt_project.yml');
  try {
    const projectDirectory = await resolveDbtProjectDirectory({
      workspaceFilesRoot: root,
      scope,
      projectRoot,
    });
    const revision = await snapshotDbtProjectSource({
      projectDirectory,
      snapshotDirectory: directory,
      limits: DEFAULT_DBT_PROJECT_SOURCE_LIMITS,
      purpose: 'authored',
    });
    for (const file of revision.entries) {
      validateDbtGitPath(root, scope, file.path);
      if (file.bytes > MAX_FILE_BYTES) throw new InvalidWorkspacePathError(file.path);
    }
    return revision;
  } catch (error) {
    return translateSourceFailure(error, config);
  }
}
export async function withAuthoredDbtProject<T>(
  request: DbtGitRequest,
  read: (source: DbtGitSource) => Promise<T>
): Promise<T> {
  const temp = await mkdtemp(path.join(tmpdir(), 'dvt-dbt-git-'));
  try {
    const directory = path.join(temp, 'project');
    const revision = await capture(request, directory);
    return await read({ revision, directory, indexFile: path.join(temp, 'index') });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
