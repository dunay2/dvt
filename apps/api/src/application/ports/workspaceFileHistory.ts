/**
 * Owned concern: define protected workspace file-history read models and the
 * outbound repository port for file-scoped Git history queries.
 */
import type { WorkspaceGraphDraftRecord } from '@dvt/contracts';

import type { WorkspaceStorageScope } from './workspaceFiles.js';

export type WorkspaceFileHistoryEntry = {
  readonly commitSha: string;
  readonly shortSha: string;
  readonly authorName: string;
  readonly authoredAt: string;
  readonly subject: string;
  readonly path: string;
};

export interface IWorkspaceFileHistoryRepository {
  listFileHistory(
    scope: WorkspaceStorageScope,
    path: string,
    before?: string
  ): Promise<readonly WorkspaceFileHistoryEntry[]>;
  getFileVersionContent(
    scope: WorkspaceStorageScope,
    path: string,
    revision: string
  ): Promise<string | null>;
}

export type NativeRevision = Pick<WorkspaceGraphDraftRecord, 'revision' | 'scope' | 'draft'>;

export function isNativeVersionPath(path: string): boolean {
  return path === 'raven/project.json' || /^raven\/models\/[a-f0-9]{64}\.model\.json$/.test(path);
}

export type CommitWorkspaceFileVersionInput = Readonly<{
  readonly readNative?: () => Promise<NativeRevision>;
  path: string;
  expectedContentSha256: string;
  author: string;
  message?: string;
}>;

export type WorkspaceFileVersionCommitResult =
  | Readonly<{ kind: 'committed'; commitSha: string; deduplicated?: true }>
  | Readonly<{ kind: 'conflict' }>;

export interface IWorkspaceFileVersionCommandPort {
  commitFileVersion(
    scope: WorkspaceStorageScope,
    input: CommitWorkspaceFileVersionInput
  ): Promise<WorkspaceFileVersionCommitResult>;
}
