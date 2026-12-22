/** Exercise the protected command against the real workspace lock and Git history. */
import { describe, expect, it, vi } from 'vitest';

import { LocalWorkspaceFileHistoryRepository } from '../../../src/infrastructure/workspaceFiles/LocalWorkspaceFileHistoryRepository.js';
import { namedFlowView, viewPath } from '../../fixtures/namedFlowView.js';

import {
  ROUTE_SCOPE,
  SCOPE_QUERY,
  useWorkspaceFilesFixture,
  type WorkspaceFilesTestApp,
} from './workspaceFilesRoutes.fixture.js';

const url = '/workspace/files/' + encodeURIComponent(viewPath) + '?' + SCOPE_QUERY;
const content = namedFlowView(ROUTE_SCOPE);
const command = (
  value: string
): Readonly<{
  method: 'DELETE';
  url: string;
  payload: { expectedRevision: { kind: 'content_sha256'; value: string } };
}> => ({
  method: 'DELETE' as const,
  url,
  payload: { expectedRevision: { kind: 'content_sha256', value } },
});

describe('DeleteFlowView', () => {
  const { buildApp } = useWorkspaceFilesFixture();

  async function createView(
    text = content
  ): Promise<WorkspaceFilesTestApp & { contentSha256: string }> {
    const fixture = buildApp();
    const { repository } = fixture;
    await repository.saveFileContent(ROUTE_SCOPE, {
      path: viewPath,
      content: text,
      expectedRevision: { kind: 'absent' },
    });
    const { contentSha256 } = await repository.getFileContent(ROUTE_SCOPE, viewPath);
    return { ...fixture, contentSha256 };
  }

  it('removes only the confirmed working copy and keeps the original Git bytes', async () => {
    const { app, authorize, root, contentSha256 } = await createView();
    const git = new LocalWorkspaceFileHistoryRepository({ root });
    const version = await git.commitFileVersion(ROUTE_SCOPE, {
      path: viewPath,
      expectedContentSha256: contentSha256,
      author: 'tester',
    });
    if (version.kind === 'conflict') throw new Error('View changed before the test');
    const response = await app.inject(command(contentSha256));
    expect(response.statusCode).toBe(200);
    expect(response.json()).toStrictEqual({ kind: 'deleted', path: viewPath, contentSha256 });
    expect(authorize.mock.calls.map(([, scope]) => scope.action.name).sort()).toEqual([
      'workspace:files:save',
      'workspace:files:view',
    ]);
    expect((await app.inject(url)).statusCode).toBe(404);
    expect((await app.inject(command(contentSha256))).statusCode).toBe(404);
    expect((await app.inject('/workspace/files/README.md?' + SCOPE_QUERY)).json().content).toBe(
      '# Workspace'
    );
    expect(await git.getFileVersionContent(ROUTE_SCOPE, viewPath, version.commitSha)).toBe(content);
  });
  it('returns a conflict instead of deleting a concurrent edit', async () => {
    const { app, repository } = await createView();
    const result = await app.inject(command('0'.repeat(64)));
    expect(result.statusCode).toBe(409);
    expect(result.json().error.reason).toBe('workspace_file_revision_conflict');
    expect((await repository.getFileContent(ROUTE_SCOPE, viewPath)).content).toBe(content);
  });

  it.each(['{}', 'not json', namedFlowView({ ...ROUTE_SCOPE, projectId: 'elsewhere' })])(
    'refuses invalid or foreign contents (%#)',
    async (text) => {
      const { app, contentSha256, repository } = await createView(text);
      expect((await app.inject(command(contentSha256))).statusCode).toBe(400);
      expect((await repository.getFileContent(ROUTE_SCOPE, viewPath)).content).toBe(text);
    }
  );

  it.each([undefined, { kind: 'absent' }, { kind: 'content_sha256', value: 'bad' }])(
    'requires an exact digest (%#)',
    async (expectedRevision) => {
      const { app, repository } = buildApp();
      const read = vi.spyOn(repository, 'getFileContent');
      const response = await app.inject({ method: 'DELETE', url, payload: { expectedRevision } });
      expect(response.statusCode).toBe(400);
      expect(response.json().error.reason).toBe('invalid_workspace_file_revision');
      expect(read).not.toHaveBeenCalled();
    }
  );

  it.each([
    'README.md',
    'views/sub/valid.flow.json',
    'views/../model.flow.json',
    'other/sales.flow.json',
    'models/file.sql',
  ])('cannot delete %s', async (path) => {
    const { app, repository } = buildApp();
    const read = vi.spyOn(repository, 'getFileContent');
    const response = await app.inject({
      ...command('1'.repeat(64)),
      url: '/workspace/files/' + encodeURIComponent(path) + '?' + SCOPE_QUERY,
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.reason).toBe('invalid_workspace_path');
    expect(read).not.toHaveBeenCalled();
  });
  it.each(['workspace:files:view', 'workspace:files:save'])(
    'requires %s before reading',
    async (missing) => {
      const { app, repository } = buildApp({ denied: missing });
      const read = vi.spyOn(repository, 'getFileContent');
      const denied = await app.inject(command('a'.repeat(64)));
      expect(denied.statusCode).toBe(403);
      expect(read).not.toHaveBeenCalled();
    }
  );
  it('rejects unauthenticated requests without running authorization', async () => {
    const { app, authorize } = buildApp({ authenticated: false });
    expect((await app.inject(command('1'.repeat(64)))).statusCode).toBe(401);
    expect(authorize).not.toHaveBeenCalled();
  });
});
