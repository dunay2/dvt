/** A review of saved dbt sources in the current environment. */
export type DbtProjectGitStatus = Readonly<{
  head: string | null;
  branch: 'main';
  files: number;
  contentSha256: string;
  changes: readonly Readonly<{ path: string; kind: 'added' | 'modified' | 'deleted' }>[];
}>;

export class DbtProjectGitConflict extends Error {
  public constructor() {
    super('Project content or HEAD changed after review.');
    this.name = 'DbtProjectGitConflict';
  }
}
