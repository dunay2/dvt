/** Show the selected project's verified GitHub repository independently of local file history. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ProjectDescriptor, ProjectGitHubBindingState } from '@dvt/contracts';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { queryKeys } from '../../queries/queryKeys';
import { projectGitHubService } from '../../services/projectOnboarding/projectGitHubService';
import { ProjectGitHubBindingEditor } from './ProjectGitHubBindingEditor';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

function BindingSummary({
  state,
  copy,
}: Readonly<{ state: ProjectGitHubBindingState; copy: ProjectManagementCopy }>): JSX.Element {
  return (
    <>
      {state.binding && (
        <dl className={styles.metadata}>
          <div>
            <dt>{copy.repository}</dt>
            <dd>{state.binding.fullName}</dd>
          </div>
          <div>
            <dt>{copy.githubBranch}</dt>
            <dd>{state.binding.branch}</dd>
          </div>
        </dl>
      )}
      {!state.configured && <p>{copy.githubNotConfigured}</p>}
      {state.configured && !state.binding && <p>{copy.githubUnbound}</p>}
    </>
  );
}

export function ProjectGitHubBinding({
  project,
  copy,
}: Readonly<{ project: ProjectDescriptor; copy: ProjectManagementCopy }>): JSX.Element {
  const cache = useQueryClient();
  const [opened, setOpened] = useState<ProjectGitHubBindingState>();
  const service = projectGitHubService(project);
  const queryKey = queryKeys.projects.githubBinding(project);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => service.state(signal),
    retry: false,
  });
  const state = query.data;
  if (query.isError)
    return (
      <div role="alert">
        {copy.githubReadFailed}{' '}
        <Button variant="outline" onClick={() => void query.refetch()}>
          {copy.retry}
        </Button>
      </div>
    );
  if (state == null) return <p role="status">{copy.githubLoading}</p>;
  return (
    <section className={styles.artifact} aria-label="GitHub">
      <div className={styles.artifactBar}>
        <h3>GitHub</h3>
        {state.canManage && state.configured && (
          <Button size="sm" variant="outline" onClick={() => setOpened(state)}>
            {copy.githubConfigure}
          </Button>
        )}
      </div>
      <BindingSummary state={state} copy={copy} />
      {opened && (
        <ProjectGitHubBindingEditor
          copy={copy}
          project={project}
          state={opened}
          service={service}
          onClose={() => setOpened(undefined)}
          onRefresh={() => cache.invalidateQueries({ queryKey })}
        />
      )}
    </section>
  );
}
