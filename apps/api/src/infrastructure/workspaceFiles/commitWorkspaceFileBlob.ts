/** Append the confirmed bytes to a file's own Git ref with a compare-and-swap. */
import path from 'node:path';

import type {
  CommitWorkspaceFileVersionInput,
  WorkspaceFileVersionCommitResult,
} from '../../application/ports/workspaceFileHistory.js';

import type { LocalWorkspaceFileVersionGit } from './LocalWorkspaceFileVersionGit.js';

export type FileVersionAddress = Readonly<{
  git: LocalWorkspaceFileVersionGit;
  ref: string;
  workspacePath: string;
  treePath?: string;
}>;
export async function commitWorkspaceFileBlob(
  { git, ref, workspacePath }: FileVersionAddress,
  input: CommitWorkspaceFileVersionInput,
  content: string
): Promise<WorkspaceFileVersionCommitResult> {
  await git.initialize();
  const tip = await git.readRef(ref);
  const blob = (await git.run(['hash-object', '-w', '--stdin'], content)).trim();
  if (tip && (await git.readRef(`${tip}:content`)) === blob) {
    return { kind: 'committed', commitSha: tip, deduplicated: true };
  }

  const tree = (await git.run(['mktree'], `100644 blob ${blob}\tcontent\n`)).trim();
  return publishWorkspaceTree({ address: { git, ref, workspacePath }, input, tree, tip });
}

export async function publishWorkspaceTree({
  address,
  input,
  tree,
  tip,
}: Readonly<{
  address: FileVersionAddress;
  input: CommitWorkspaceFileVersionInput;
  tree: string;
  tip: string | null;
}>): Promise<WorkspaceFileVersionCommitResult> {
  const { git, ref, workspacePath } = address;
  if (tip && (await git.readRef(tip + '^{tree}')) === tree)
    return { kind: 'committed', commitSha: tip, deduplicated: true };
  const subject = input.message ?? `Save ${path.posix.basename(workspacePath)}`;
  const commitSha = (
    await git.run(['commit-tree', tree, ...(tip ? ['-p', tip] : [])], `${subject}\n`, input.author)
  ).trim();
  try {
    await git.run(['update-ref', ref, commitSha, tip ?? '0'.repeat(commitSha.length)]);
  } catch (error) {
    if ((await git.readRef(ref)) !== tip) return { kind: 'conflict' };
    throw error;
  }
  return { kind: 'committed', commitSha };
}
