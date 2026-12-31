/** Review or commit a single dbt root, independently of other managed histories. */
import type { DbtProjectGitStatus } from '../../application/ports/dbtProjectGit.js';
import type {
  CommitWorkspaceFileVersionInput,
  WorkspaceFileVersionCommitResult,
} from '../../application/ports/workspaceFileHistory.js';
import type { WorkspaceStorageScope } from '../../application/ports/workspaceFiles.js';

import { publishWorkspaceTree, type FileVersionAddress } from './commitWorkspaceFileBlob.js';
import { reviewDbtTree, writeDbtTree } from './DbtGitIndex.js';
import { withAuthoredDbtProject, type DbtGitRequest, type DbtGitSource } from './dbtGitSource.js';
import { dbtConfigurationRoot, dbtProjectGitAddress } from './dbtProjectGitAddress.js';

export class DbtProjectGit {
  private readonly address: FileVersionAddress;
  private readonly request: DbtGitRequest;

  public constructor(root: string, scope: WorkspaceStorageScope, config: string) {
    const projectRoot = dbtConfigurationRoot(config);
    this.address = dbtProjectGitAddress(root, scope, config, projectRoot);
    this.request = { root, scope, projectRoot };
  }
  private async head(): Promise<string | null> {
    const { git, ref } = this.address;
    return (await git.exists()) ? git.readRef(ref) : null;
  }
  public status(): Promise<DbtProjectGitStatus> {
    return withAuthoredDbtProject(this.request, async (source) => {
      const head = await this.head();
      const changes = await reviewDbtTree(this.address.git, source, head);
      return {
        head,
        branch: 'main' as const,
        contentSha256: source.revision.sha256,
        files: source.revision.files,
        changes,
      };
    });
  }
  public commit(input: CommitWorkspaceFileVersionInput): Promise<WorkspaceFileVersionCommitResult> {
    return withAuthoredDbtProject(
      this.request,
      async (source): Promise<WorkspaceFileVersionCommitResult> => {
        if (source.revision.sha256 !== input.expectedContentSha256) return { kind: 'conflict' };
        const tip = await this.head();
        if (tip !== input.dbtProject?.expectedHead) return this.resolveReplay(tip, source);
        const { git } = this.address;
        await git.initialize('main');
        const tree = await writeDbtTree(git, source);
        return publishWorkspaceTree({ address: this.address, input, tree, tip });
      }
    );
  }
  private async resolveReplay(
    tip: string | null,
    source: DbtGitSource
  ): Promise<WorkspaceFileVersionCommitResult> {
    if (tip && !(await reviewDbtTree(this.address.git, source, tip)).length)
      return { kind: 'committed', commitSha: tip, deduplicated: true };
    return { kind: 'conflict' };
  }
}
