// @vitest-environment jsdom
/** Verify that only the authorized tenant installation catalog can supply a binding. */
import { act } from 'react';
import { fireEvent, screen } from '@testing-library/dom';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, it, vi } from 'vitest';
import { withTestQueryClient, waitForReactQuery } from '../../../testing/reactQueryHarness';
import { ProjectGitHubBinding } from './ProjectGitHubBinding';
import { resolveProjectManagementCopy } from './projectManagementCopy';

const service = vi.hoisted(() => ({ state: vi.fn(), repositories: vi.fn(), save: vi.fn() }));
vi.mock('../../services/projectOnboarding/projectGitHubService', () => ({
  projectGitHubService: () => service,
}));
const copy = resolveProjectManagementCopy('en');
const project = {
  tenantId: 'acme',
  projectId: 'analytics',
  name: 'Analytics',
  environmentIds: ['dev'],
};
function view(): JSX.Element {
  const router = createMemoryRouter([
    { path: '/', element: <ProjectGitHubBinding copy={copy} project={project} /> },
  ]);
  return <RouterProvider router={router} />;
}
it('shows missing operator configuration without listing installation repositories', async () => {
  service.state.mockResolvedValue({
    binding: null,
    installations: [],
    configured: false,
    canManage: true,
  });
  const mounted = await withTestQueryClient(view());
  try {
    await waitForReactQuery(() => screen.queryByText(copy.githubNotConfigured) != null);
    expect(screen.queryByRole('button', { name: copy.githubConfigure })).toBeNull();
    expect(service.repositories).not.toHaveBeenCalled();
  } finally {
    await mounted.cleanup();
  }
});
it('saves the selected numeric repository and edited branch only after confirmation', async () => {
  service.state.mockResolvedValue({
    binding: null,
    installations: ['88'],
    configured: true,
    canManage: true,
  });
  service.repositories.mockResolvedValue({
    repositories: [{ id: '12', fullName: 'acme/etl', defaultBranch: 'main' }],
    nextPage: null,
  });
  service.save.mockResolvedValue({
    installationId: '88',
    repositoryId: '12',
    fullName: 'acme/etl',
    branch: 'release',
    revision: 1,
  });
  const mounted = await withTestQueryClient(view());
  try {
    await waitForReactQuery(
      () => screen.queryByRole('button', { name: copy.githubConfigure }) != null
    );
    await act(async () => screen.getByRole('button', { name: copy.githubConfigure }).click());
    await waitForReactQuery(() => screen.queryByRole('option', { name: 'acme/etl' }) != null);
    await act(() =>
      fireEvent.change(screen.getByLabelText(copy.repository), { target: { value: '12' } })
    );
    await act(() =>
      fireEvent.change(screen.getByLabelText(copy.githubBranch), { target: { value: 'release' } })
    );
    expect(service.save).not.toHaveBeenCalled();
    await act(async () => screen.getByRole('button', { name: copy.save }).click());
    await waitForReactQuery(() => screen.queryByRole('dialog') == null);
    expect(service.save).toHaveBeenCalledWith({
      installationId: '88',
      repositoryId: '12',
      branch: 'release',
      expectedRevision: 0,
    });
  } finally {
    await mounted.cleanup();
  }
});
