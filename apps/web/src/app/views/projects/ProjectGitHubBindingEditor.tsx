/** Confirm a repository and base branch offered by the selected installation. */
import { useInfiniteQuery } from '@tanstack/react-query';
import type { ProjectDescriptor, ProjectGitHubBindingState } from '@dvt/contracts';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { queryKeys } from '../../queries/queryKeys';
import type { projectGitHubService } from '../../services/projectOnboarding/projectGitHubService';
import { ProjectEditDialog } from './ProjectEditDialog';
import type { ProjectManagementCopy } from './projectManagementCopy';

type Props = Readonly<{
  project: ProjectDescriptor;
  copy: ProjectManagementCopy;
  state: ProjectGitHubBindingState;
  service: ReturnType<typeof projectGitHubService>;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}>;

type Selection = Readonly<{ installationId: string; repositoryId: string; branch: string }>;

function initialSelection(state: ProjectGitHubBindingState): Selection {
  const binding = state.binding;
  if (binding && state.installations.includes(binding.installationId)) {
    return {
      installationId: binding.installationId,
      repositoryId: binding.repositoryId,
      branch: binding.branch,
    };
  }
  return { installationId: state.installations[0] ?? '', repositoryId: '', branch: '' };
}

type RepoOption = Readonly<{ id: string; fullName: string; defaultBranch: string }>;
function repositoryOptions(
  page: readonly RepoOption[],
  current: ProjectGitHubBindingState['binding'],
  installation: string
): readonly RepoOption[] {
  if (current?.installationId !== installation) return page;
  if (page.some((repo) => repo.id === current.repositoryId)) return page;
  return [
    { id: current.repositoryId, fullName: current.fullName, defaultBranch: current.branch },
    ...page,
  ];
}

function RepositoryPicker({
  project,
  copy,
  service,
  selection,
  current,
  onSelect,
}: Pick<Props, 'project' | 'copy' | 'service'> & {
  selection: Selection;
  current: ProjectGitHubBindingState['binding'];
  onSelect: (id: string, branch: string) => void;
}): JSX.Element {
  const { installationId, repositoryId } = selection;
  const pages = useInfiniteQuery({
    queryKey: queryKeys.projects.githubRepositories(project, installationId),
    queryFn: ({ pageParam, signal }) => service.repositories(installationId, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (page) => page.nextPage,
    retry: false,
  });
  const repositories = pages.data?.pages.flatMap((page) => page.repositories) ?? [];

  const displayed = repositoryOptions(repositories, current, installationId);
  function select(id: string): void {
    const repository = displayed.find((item) => item.id === id);
    onSelect(id, repository?.defaultBranch ?? '');
  }
  return (
    <>
      <label>
        {copy.repository}
        <select value={repositoryId} onChange={(event) => select(event.target.value)}>
          <option value="">{copy.githubChooseRepository}</option>
          {displayed.map((repo) => (
            <option value={repo.id} key={repo.id}>
              {repo.fullName}
            </option>
          ))}
        </select>
      </label>
      {pages.isLoading && <p role="status">{copy.githubLoading}</p>}
      {pages.isError && (
        <p role="alert">
          {copy.githubReadFailed}{' '}
          <Button type="button" variant="outline" onClick={() => void pages.refetch()}>
            {copy.retry}
          </Button>
        </p>
      )}
      {pages.isSuccess && repositories.length === 0 && <p>{copy.githubEmptyCatalog}</p>}
      {pages.hasNextPage && (
        <Button
          type="button"
          variant="outline"
          disabled={pages.isFetchingNextPage}
          onClick={() => void pages.fetchNextPage()}
        >
          {copy.githubMore}
        </Button>
      )}
    </>
  );
}

export function ProjectGitHubBindingEditor({
  project,
  copy,
  state,
  service,
  onClose,
  onRefresh,
}: Props): JSX.Element {
  const [initial] = useState(() => initialSelection(state));
  const [selection, setSelection] = useState(initial);
  const { installationId, repositoryId, branch } = selection;
  const dirty =
    installationId !== initial.installationId ||
    repositoryId !== initial.repositoryId ||
    branch !== initial.branch;
  async function save(): Promise<string | undefined> {
    const result = await service.save({
      ...selection,
      expectedRevision: state.binding?.revision ?? 0,
    });
    if (result === 'unavailable') return copy.githubTargetUnavailable;
    await onRefresh();
    if (result === 'conflict') return copy.githubConflict;
    if (result === 'denied') return copy.profileForbidden;
    onClose();
    return undefined;
  }
  return (
    <ProjectEditDialog
      title={copy.githubConfigure}
      context={project.name}
      dirty={dirty}
      valid={Boolean(repositoryId && branch.trim())}
      onClose={onClose}
      onSave={save}
      copy={copy}
    >
      <label>
        {copy.githubInstallation}
        <select
          value={installationId}
          onChange={(event) =>
            setSelection({ installationId: event.target.value, repositoryId: '', branch: '' })
          }
        >
          {state.installations.map((id) => (
            <option value={id} key={id}>
              {id}
            </option>
          ))}
        </select>
      </label>
      <RepositoryPicker
        project={project}
        copy={copy}
        service={service}
        selection={selection}
        current={state.binding}
        onSelect={(id, defaultBranch) =>
          setSelection({ installationId, repositoryId: id, branch: defaultBranch })
        }
      />
      <label>
        {copy.githubBranch}
        <input
          required
          maxLength={255}
          value={branch}
          onChange={(event) => setSelection({ ...selection, branch: event.target.value })}
        />
      </label>
    </ProjectEditDialog>
  );
}
