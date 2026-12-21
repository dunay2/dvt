// @vitest-environment jsdom
/** Verify selected-environment admission and the real file history surface. */
import { act } from 'react';
import { DEFAULT_USER_PERMISSIONS, useAuthorizationStore } from '../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { fireEvent, screen } from '@testing-library/dom';
import { expect, it, vi, type Mock } from 'vitest';
import { createAppServicesTestOverrides } from '../../../testing/appServicesTestDoubles';
import { withTestQueryClient, waitForReactQuery } from '../../../testing/reactQueryHarness';
import { AppServicesProvider } from '../../services/AppServicesContext';
import { ProjectEnvironmentResources } from './ProjectEnvironmentResources';
import { resolveProjectManagementCopy } from './projectManagementCopy';

const config = 'sales/dbt_project.yml';
const sha = 'a'.repeat(40);
const status = {
  head: null,
  branch: 'main',
  files: 2,
  contentSha256: 'c'.repeat(64),
  changes: [
    { path: 'models/orders.sql', kind: 'added' },
    { path: 'dbt_project.yml', kind: 'added' },
  ],
};
type ProjectServices = ReturnType<typeof createAppServicesTestOverrides> & {
  workspaceFileHistoryQuery: {
    getDbtProjectGitStatus: Mock;
    getFileHistory: Mock;
    getFileVersionContent: Mock;
  };
  workspaceFileVersionCommand: { commitFileVersion: Mock };
};
function projectServices(): ProjectServices {
  const files = [
    config,
    'sales/models/orders.sql',
    'other/dbt_project.yml',
    'other/macros/round.sql',
  ];
  return {
    ...createAppServicesTestOverrides(),
    workspaceFilesQuery: {
      listFiles: vi
        .fn()
        .mockResolvedValue(
          files.map((path) => ({ path, name: path.split('/').pop(), kind: 'file' }))
        ),
      getFileContent: vi.fn().mockImplementation(async (path: string) => ({
        path,
        language: 'text',
        content: 'name: sales',
      })),
    },
    workspaceFileHistoryQuery: {
      getDbtProjectGitStatus: vi
        .fn()
        .mockResolvedValueOnce(status)
        .mockResolvedValue({ ...status, head: sha, changes: [] }),
      getFileHistory: vi.fn().mockResolvedValue([]),
      getFileVersionContent: vi.fn(),
    },
    workspaceFileVersionCommand: {
      commitFileVersion: vi.fn().mockResolvedValue({ kind: 'committed', commitSha: sha }),
    },
  };
}
async function mountProjects(
  services: ProjectServices,
  canSaveFiles: boolean
): Promise<{ select: (path: string) => Promise<void>; cleanup: () => Promise<void> }> {
  const copy = resolveProjectManagementCopy('en');
  const previous = useAuthorizationStore.getState();
  const previousLanguage = useApplicationLanguageStore.getState().language;
  useApplicationLanguageStore.setState({ language: 'en' });
  useAuthorizationStore
    .getState()
    .setUserPermissions(
      { ...DEFAULT_USER_PERMISSIONS, canBrowseFiles: true, canSaveFiles },
      'git-editor'
    );
  const mounted = await withTestQueryClient(
    <AppServicesProvider overrides={services}>
      <ProjectEnvironmentResources
        section="repository"
        copy={copy}
        active
        scope={services.sessionContext!.getWorkspaceScope()}
      />
    </AppServicesProvider>
  );
  async function select(path: string): Promise<void> {
    await act(() =>
      fireEvent.change(screen.getByLabelText(copy.repositoryFile), { target: { value: path } })
    );
  }
  await waitForReactQuery(() => Boolean(screen.queryByLabelText(copy.repositoryFile)));
  await select(config);
  return {
    select,
    cleanup: async () => {
      await mounted.cleanup();
      useAuthorizationStore.setState(previous);
      useApplicationLanguageStore.setState({ language: previousLanguage });
    },
  };
}
it('reviews the saved project on demand, confirms the exact tree and refreshes file history', async () => {
  const services = projectServices();
  const { getDbtProjectGitStatus, getFileHistory } = services.workspaceFileHistoryQuery;
  const { commitFileVersion } = services.workspaceFileVersionCommand;
  const { cleanup, select } = await mountProjects(services, true);
  try {
    await waitForReactQuery(() => getFileHistory.mock.calls.length > 0);
    expect(getDbtProjectGitStatus).not.toHaveBeenCalled();
    await act(async () => screen.getByRole('button', { name: 'Review Git changes' }).click());
    await waitForReactQuery(() =>
      Boolean(screen.queryByRole('button', { name: 'Commit project' }))
    );
    expect(getDbtProjectGitStatus).toHaveBeenCalledWith({
      path: config,
      scope: expect.any(Object),
    });
    expect(screen.getByText('models/orders.sql')).toBeDefined();
    expect(commitFileVersion).not.toHaveBeenCalled();
    await act(() =>
      fireEvent.change(screen.getByLabelText('Commit message (optional)'), {
        target: { value: '  Sales tests  ' },
      })
    );
    await act(async () => screen.getByRole('button', { name: 'Commit project' }).click());
    await waitForReactQuery(() => Boolean(screen.queryByText('No saved changes to commit.')));
    expect(commitFileVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        path: config,
        expectedContentSha256: status.contentSha256,
        dbtProject: { expectedHead: null },
        message: 'Sales tests',
      })
    );
    expect(getFileHistory.mock.calls.length).toBeGreaterThan(1);
    await select('sales/models/orders.sql');
    await waitForReactQuery(
      () => getFileHistory.mock.calls.at(-1)?.[0] === 'sales/models/orders.sql'
    );
    expect(getFileHistory.mock.calls.at(-1)?.[2]).toMatchObject({ dbtProjectRoot: 'sales' });
    expect(screen.getAllByRole('region', { name: config })).toHaveLength(1);
    expect(screen.getByText('No saved changes to commit.')).toBeDefined();
    await select('other/macros/round.sql');
    await waitForReactQuery(
      () => getFileHistory.mock.calls.at(-1)?.[2]?.dbtProjectRoot === 'other'
    );
    expect(screen.queryByText('No saved changes to commit.')).toBeNull();
    expect(getDbtProjectGitStatus).toHaveBeenCalledTimes(2);
  } finally {
    await cleanup();
  }
});

it('permits a read-only review without exposing a project commit', async () => {
  const services = projectServices();
  const { cleanup } = await mountProjects(services, false);
  try {
    await act(async () => screen.getByRole('button', { name: 'Review Git changes' }).click());
    await waitForReactQuery(() => Boolean(screen.queryByText('models/orders.sql')));
    expect(screen.queryByRole('button', { name: 'Commit project' })).toBeNull();
    expect(services.workspaceFileVersionCommand.commitFileVersion).not.toHaveBeenCalled();
  } finally {
    await cleanup();
  }
});
it('admits repository reads only for the active environment and versions eligible SQL files', async () => {
  const copy = resolveProjectManagementCopy('en');
  const paths = ['dbt_project.yml', 'operations/check.sql'];
  const files = vi
    .fn()
    .mockResolvedValue(paths.map((path) => ({ path, name: path, kind: 'file' })));
  const content = vi.fn(async (path: string) => ({
    path,
    name: path,
    language: 'text',
    content: 'SELECT 1',
    lastModified: '',
    contentSha256: '',
  }));
  const history = vi.fn().mockResolvedValue([]);
  const commit = vi.fn().mockResolvedValue({ kind: 'committed', commitSha: 'b'.repeat(40) });
  const services = {
    ...createAppServicesTestOverrides(),
    workspaceFilesQuery: { listFiles: files, getFileContent: content },
    workspaceFileHistoryQuery: {
      getDbtProjectGitStatus: vi.fn(),
      getFileHistory: history,
      getFileVersionContent: vi.fn(),
    },
    workspaceFileVersionCommand: { commitFileVersion: commit },
  };
  const view = (active: boolean): JSX.Element => (
    <AppServicesProvider overrides={services}>
      <ProjectEnvironmentResources
        section="repository"
        copy={copy}
        active={active}
        scope={services.sessionContext!.getWorkspaceScope()}
      />
    </AppServicesProvider>
  );
  const mounted = await withTestQueryClient(view(false));
  try {
    expect(files).not.toHaveBeenCalled();
    await mounted.render(view(true));
    await waitForReactQuery(() => history.mock.calls.length === 1);
    expect(history.mock.calls[0]?.[0]).toBe(paths[0]);
    expect(screen.getByRole('heading', { name: copy.repositoryIdentity })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Commit' })).toBeNull();
    await act(() =>
      fireEvent.change(screen.getByLabelText(copy.repositoryFile), { target: { value: paths[1] } })
    );
    await waitForReactQuery(() => history.mock.calls.length === 2);
    expect(history.mock.calls[1]?.[0]).toBe(paths[1]);
    act(() => {
      fireEvent.change(screen.getByLabelText('Commit message (optional)'), {
        target: { value: 'Describe the change' },
      });
    });
    await act(async () => screen.getByRole('button', { name: 'Commit' }).click());
    expect(commit).toHaveBeenCalledWith(
      expect.objectContaining({ path: paths[1], message: 'Describe the change' })
    );
    expect(screen.queryByRole('link')).toBeNull();
  } finally {
    await mounted.cleanup();
  }
});
