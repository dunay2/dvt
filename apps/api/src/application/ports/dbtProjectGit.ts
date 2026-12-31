/** The saved, authored dbt project and the branch tip reviewed by the user. */
export type DbtProjectChange = Readonly<{
  path: string;
  kind: 'added' | 'modified' | 'deleted';
}>;

export type DbtProjectGitStatus = Readonly<{
  branch: 'main';
  head: string | null;
  contentSha256: string;
  files: number;
  changes: readonly DbtProjectChange[];
}>;

export type DbtProjectCommitReview = Readonly<{ expectedHead: string | null }>;
