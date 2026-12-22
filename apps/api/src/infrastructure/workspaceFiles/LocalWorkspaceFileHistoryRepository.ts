/** Owned concern: persist and project version history for one scoped workspace file. */
import path from 'node:path';

import { flowViewName } from '@dvt/contracts';

import type { DbtProjectGitStatus } from '../../application/ports/dbtProjectGit.js';
import { isNativeVersionPath } from '../../application/ports/workspaceFileHistory.js';
import type {
  CommitWorkspaceFileVersionInput,
  IWorkspaceFileHistoryRepository,
  IWorkspaceFileVersionCommandPort,
  WorkspaceFileHistoryEntry,
  WorkspaceFileVersionCommitResult,
  WorkspaceVersionScope,
} from '../../application/ports/workspaceFileHistory.js';
import {
  InvalidWorkspacePathError,
  type WorkspaceStorageScope,
} from '../../application/ports/workspaceFiles.js';

import { commitWorkspaceFileBlob, type FileVersionAddress } from './commitWorkspaceFileBlob.js';
import { DbtProjectGit } from './DbtProjectGit.js';
import { sharedLocalWorkspaceFileMutationCoordinator } from './LocalWorkspaceFileMutationCoordinator.js';
import { LocalWorkspaceFileRepository } from './LocalWorkspaceFileRepository.js';
import type { LocalWorkspaceFileVersionGit } from './LocalWorkspaceFileVersionGit.js';
import { commitNativeFlow } from './NativeFlowGit.js';
import { readWorkspaceVersionLog } from './readWorkspaceVersionLog.js';
import { workspaceFileVersionAddress } from './workspaceFileVersionAddress.js';
import { resolveWorkspaceScopeMutationLockKey } from './workspaceScopeStoragePath.js';

const COMMIT_ID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

function isVersionedWorkspaceFile({ workspacePath: file }: FileVersionAddress): boolean {
  if (file.startsWith('operations/')) return path.posix.extname(file).toLowerCase() === '.sql';
  return flowViewName(file) !== null || isNativeVersionPath(file);
}

export class LocalWorkspaceFileHistoryRepository
  implements IWorkspaceFileHistoryRepository, IWorkspaceFileVersionCommandPort
{
  private readonly files: LocalWorkspaceFileRepository;

  public constructor(private readonly options: Readonly<{ root: string; maxEntries?: number }>) {
    this.files = new LocalWorkspaceFileRepository({ root: options.root });
  }

  public async getDbtProjectGitStatus(
    scope: WorkspaceStorageScope,
    config: string
  ): Promise<DbtProjectGitStatus> {
    return new DbtProjectGit(this.options.root, scope, config).status();
  }

  public async listFileHistory(
    scope: WorkspaceVersionScope,
    requestPath: string,
    before?: string
  ): Promise<readonly WorkspaceFileHistoryEntry[]> {
    const address = workspaceFileVersionAddress(this.options.root, scope, requestPath);
    const { git, ref } = address;
    const tip = (await git.exists()) ? await git.readRef(ref) : null;
    if (!tip) return [];
    await this.validateHistoryCursor({ git, tip, before, requestPath });
    return readWorkspaceVersionLog(address, { tip, before, max: this.options.maxEntries ?? 20 });
  }

  public async getFileVersionContent(
    scope: WorkspaceVersionScope,
    requestPath: string,
    revision: string
  ): Promise<string | null> {
    const { git, ref, treePath } = workspaceFileVersionAddress(
      this.options.root,
      scope,
      requestPath
    );
    if (!COMMIT_ID.test(revision)) throw new InvalidWorkspacePathError(requestPath);
    const tip = (await git.exists()) ? await git.readRef(ref) : null;
    if (!tip || !(await git.contains(tip, revision))) return null;
    const key = treePath ?? 'content';
    if (!(await git.readRef(revision + ':' + key))) return null;
    return git.run(['cat-file', 'blob', revision + ':' + key]);
  }

  public commitFileVersion(
    scope: WorkspaceStorageScope,
    input: CommitWorkspaceFileVersionInput
  ): Promise<WorkspaceFileVersionCommitResult> {
    if (input.dbtProject) {
      const dbt = new DbtProjectGit(this.options.root, scope, input.path);
      return sharedLocalWorkspaceFileMutationCoordinator.runExclusive(
        resolveWorkspaceScopeMutationLockKey(this.options.root, scope),
        () => dbt.commit(input)
      );
    }
    const address = workspaceFileVersionAddress(this.options.root, scope, input.path);
    if (!isVersionedWorkspaceFile(address)) {
      throw new InvalidWorkspacePathError(input.path);
    }
    return sharedLocalWorkspaceFileMutationCoordinator.runExclusive(
      resolveWorkspaceScopeMutationLockKey(this.options.root, scope),
      () => this.commitLockedFileVersion(scope, input, address)
    );
  }

  private async commitLockedFileVersion(
    scope: WorkspaceStorageScope,
    input: CommitWorkspaceFileVersionInput,
    address: FileVersionAddress
  ): Promise<WorkspaceFileVersionCommitResult> {
    if (isNativeVersionPath(input.path))
      return commitNativeFlow({ address, input, scope, files: this.files });
    const file = await this.files.getFileContent(scope, input.path);
    if (file.contentSha256 !== input.expectedContentSha256) return { kind: 'conflict' };

    return commitWorkspaceFileBlob(address, input, file.content);
  }

  private async validateHistoryCursor({
    git,
    tip,
    before,
    requestPath,
  }: {
    git: LocalWorkspaceFileVersionGit;
    tip: string;
    before: string | undefined;
    requestPath: string;
  }): Promise<void> {
    if (before === undefined) return;
    if (!COMMIT_ID.test(before)) throw new InvalidWorkspacePathError(requestPath);
    if (!(await git.contains(tip, before))) throw new InvalidWorkspacePathError(requestPath);
  }
}
