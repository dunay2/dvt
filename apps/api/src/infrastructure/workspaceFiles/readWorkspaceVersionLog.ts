/** Project path-filtered Git log rows into the history read model. */
import {
  isNativeVersionPath,
  type WorkspaceFileHistoryEntry,
} from '../../application/ports/workspaceFileHistory.js';

import type { FileVersionAddress } from './commitWorkspaceFileBlob.js';

const FIELD_SEPARATOR = '\u001f';
const HISTORY_FORMAT = `%H${FIELD_SEPARATOR}%h${FIELD_SEPARATOR}%an${FIELD_SEPARATOR}%aI${FIELD_SEPARATOR}%s`;

export async function readWorkspaceVersionLog(
  { git, workspacePath }: FileVersionAddress,
  { tip, before, max }: Readonly<{ tip: string; before: string | undefined; max: number }>
): Promise<readonly WorkspaceFileHistoryEntry[]> {
  const stdout = await git.run([
    'log',
    '--no-renames',
    `--max-count=${max}`,
    `--format=${HISTORY_FORMAT}`,
    ...(before === undefined ? [tip] : ['--skip=1', before]),
    ...(isNativeVersionPath(workspacePath)
      ? ['--diff-filter=AM', '--', workspacePath.slice(6)]
      : []),
  ]);
  return stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [commitSha = '', shortSha = '', authorName = '', authoredAt = '', ...subject] =
        line.split(FIELD_SEPARATOR);
      return {
        commitSha,
        shortSha,
        authorName,
        authoredAt,
        subject: subject.join(FIELD_SEPARATOR),
        path: workspacePath,
      };
    });
}
