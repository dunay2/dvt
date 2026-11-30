/** Project documentation and dbt configuration live in the active workspace file tree. */
import type { WorkspaceFileEntry } from '../../ports/workspace';
import { resolveFileCreationPath } from '../code/workspaceFileCreationModel';

export type ProjectArtifactSection = 'documentation' | 'configuration';

export function documentPath(input: string): string | null {
  const path = resolveFileCreationPath('.', input);
  if (!path || path.split('/').some((part) => part.startsWith('.'))) return null;
  return path.toLowerCase().endsWith('.md') ? path : null;
}

const configurationNames = ['dbt_project.yml', 'packages.yml', 'dependencies.yml', 'selectors.yml'];

export function projectFilesForSection(
  files: readonly WorkspaceFileEntry[],
  section: ProjectArtifactSection
): WorkspaceFileEntry[] {
  if (section === 'documentation') return files.filter((file) => documentPath(file.path) != null);
  const roots = new Set(
    files
      .filter((file) => file.name === 'dbt_project.yml')
      .map((file) => file.path.slice(0, -file.name.length))
  );
  return files.filter(
    (file) =>
      configurationNames.includes(file.name) && roots.has(file.path.slice(0, -file.name.length))
  );
}
