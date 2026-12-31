/** Identify the closest owning dbt root, keeping standalone operations in their existing Git history. */
import type { WorkspaceFileEntry } from '../../ports/workspace';
import { isWorkspaceOperationSqlPath } from '../code/codeWorkspaceFileEditPosture';

export type ProjectGitTarget = Readonly<{ configuration: string; projectRoot: string }>;
export function projectGitTarget(
  files: readonly WorkspaceFileEntry[],
  selected: string | undefined
): ProjectGitTarget | undefined {
  if (!selected || isWorkspaceOperationSqlPath(selected)) return;
  const roots = new Set(
    files.filter((file) => file.name === 'dbt_project.yml').map((file) => file.path)
  );
  let prefix = selected;
  while (prefix) {
    const separator = prefix.lastIndexOf('/');
    const base = prefix.slice(0, separator + 1);
    const configuration = base + 'dbt_project.yml';
    if (roots.has(configuration)) return { configuration, projectRoot: base.slice(0, -1) || '.' };
    prefix = prefix.slice(0, Math.max(0, separator));
  }
  return undefined;
}
