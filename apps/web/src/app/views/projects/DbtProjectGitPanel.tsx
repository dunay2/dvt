/** Present one local dbt branch and the exact saved revision under review. */
import { GitBranch } from 'lucide-react';
import { Button } from '../../components/ui/button';
import type { DbtProjectGitStatus } from '../../ports/dbtProjectGit';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCodeViewCopy } from '../code/codeViewCopy';
import { WorkspaceCommitForm } from '../code/WorkspaceCommitForm';
import { dbtGitCopy, type DbtGitCopy } from './dbtProjectGitCopy';
import type { ProjectGitTarget } from './dbtProjectGitModel';
import { useDbtProjectGit } from './useDbtProjectGit';
import styles from './ProjectsView.module.css';

type GitPanelState = ReturnType<typeof useDbtProjectGit>;

function ReviewDetails({
  status,
  copy,
}: Readonly<{ status: DbtProjectGitStatus; copy: DbtGitCopy }>): JSX.Element {
  const { head, branch, files, changes, contentSha256 } = status;
  return (
    <>
      <div className={styles.gitFacts}>
        <span>
          <GitBranch aria-hidden="true" size={14} />
          {branch}
        </span>
        <span>
          HEAD <code title={head ?? undefined}>{head?.slice(0, 12) ?? copy.first}</code>
        </span>
        <span>
          {copy.files} <strong>{files}</strong>
        </span>
      </div>
      <details>
        <summary>
          {copy.revision} · {contentSha256.slice(0, 12)}
        </summary>
        <code>{contentSha256}</code>
        {head && <code>HEAD {head}</code>}
      </details>
      {changes.length === 0 ? (
        <p>{copy.clean}</p>
      ) : (
        <ul className={styles.gitChanges} aria-label={copy.review}>
          {changes.map((change) => (
            <li key={change.path}>
              <span>{copy[change.kind]}</span>
              <code>{change.path}</code>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.muted}>{copy.policy}</p>
    </>
  );
}

function CommitProject({
  state,
  copy,
}: Readonly<{ state: GitPanelState; copy: DbtGitCopy }>): JSX.Element | null {
  const language = useApplicationLanguageStore((s) => s.language);
  const { writable, status, command, loading } = state;
  if (!status?.changes.length) return null;
  if (!writable) return <p>{copy.readOnly}</p>;
  return (
    <WorkspaceCommitForm
      copy={{ ...resolveCodeViewCopy(language), versionSave: copy.commit }}
      enabled={!command.isError && !loading}
      pending={command.isPending}
      onCommit={(message, confirmed) => command.mutate(message, { onSuccess: confirmed })}
    />
  );
}

function Feedback({
  state,
  copy,
}: Readonly<{ state: GitPanelState; copy: DbtGitCopy }>): JSX.Element | null {
  if (state.unavailable) return <p role="alert">{copy.unavailable}</p>;
  if (state.command.isError)
    return <p role="alert">{state.conflict ? copy.conflict : copy.error}</p>;
  if (state.command.isSuccess)
    return (
      <p role="status">
        {copy.saved} <code>{state.command.data.commitSha.slice(0, 12)}</code>
      </p>
    );
  return null;
}

export function DbtProjectGitPanel({
  target,
}: Readonly<{ target: ProjectGitTarget }>): JSX.Element {
  const language = useApplicationLanguageStore((s) => s.language);
  const copy = dbtGitCopy(language);
  const state = useDbtProjectGit(target);
  return (
    <section
      className={styles.gitProject}
      aria-label={target.configuration}
      data-slot="dbt-project-git"
    >
      <div className={styles.artifactBar}>
        <h3>{target.configuration}</h3>
        <Button
          size="sm"
          variant="outline"
          onClick={state.refresh}
          disabled={state.loading || state.command.isPending}
        >
          {state.loading ? copy.reviewing : copy.review}
        </Button>
      </div>
      {state.status && <ReviewDetails status={state.status} copy={copy} />}
      <Feedback state={state} copy={copy} />
      <CommitProject state={state} copy={copy} />
    </section>
  );
}
