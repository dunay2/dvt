// @vitest-environment jsdom
/** Verify selected-environment admission and the real file history surface. */
import { act } from 'react';
import { fireEvent, screen } from '@testing-library/dom';
import { expect, it, vi } from 'vitest';
import { createAppServicesTestOverrides } from '../../../testing/appServicesTestDoubles';
import { withTestQueryClient, waitForReactQuery } from '../../../testing/reactQueryHarness';
import { AppServicesProvider } from '../../services/AppServicesContext';
import { ProjectEnvironmentResources } from './ProjectEnvironmentResources';
import { resolveProjectManagementCopy } from './projectManagementCopy';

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
    workspaceFileHistoryQuery: { getFileHistory: history, getFileVersionContent: vi.fn() },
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
