/**
 * Owned concern: execute the GetWorkspaceFileHistory query against the
 * workspace file-history repository port.
 */
import type {
  IWorkspaceFileHistoryRepository,
  WorkspaceFileHistoryEntry,
  WorkspaceVersionScope,
} from '../ports/workspaceFileHistory.js';

export class ListWorkspaceFileHistoryUseCase {
  public constructor(private readonly repository: IWorkspaceFileHistoryRepository) {}

  public async execute(
    scope: WorkspaceVersionScope,
    path: string,
    before?: string
  ): Promise<readonly WorkspaceFileHistoryEntry[]> {
    return this.repository.listFileHistory(scope, path, before);
  }
}
