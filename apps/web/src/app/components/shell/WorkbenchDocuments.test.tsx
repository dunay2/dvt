// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuthorizationStore, DEFAULT_USER_PERMISSIONS } from '../../stores/authorizationStore';
import { retainedFilePaths } from '../../views/code/ProjectFileTabs';
import { WorkbenchDocuments } from './WorkbenchDocuments';

const session = vi.hoisted(() => ({
  scope: {
    tenantId: 'tenant',
    projectId: 'sales',
    environmentId: 'dev',
    targetAdapter: 'postgres',
  },
  subscribeWorkspaceScope: () => () => {},
  getWorkspaceScopeSnapshot: () => session.scope,
}));
vi.mock('../../services/AppServicesContext', () => ({ useSessionContext: () => session }));
const initial = useAuthorizationStore.getState();
afterEach(() => {
  useAuthorizationStore.setState(initial);
  vi.unstubAllGlobals();
});

describe('retained workbench documents', () => {
  it('discards revoked files and preserves only one tab per path', () => {
    const available = new Set(['a/orders.sql', 'b/orders.sql']);
    const paths = retainedFilePaths(['deleted.sql', 'a/orders.sql'], available, 'b/orders.sql');
    expect(retainedFilePaths(paths, available, 'a/orders.sql')).toEqual([...available]);
  });

  it('drops inactive editors on scope changes or loss of access', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const host = document.createElement('div');
    const root = createRoot(host);
    const permissions = { ...DEFAULT_USER_PERMISSIONS, canExecuteSql: true };
    useAuthorizationStore.getState().setUserPermissions(permissions, 'user');
    function show(active: 'sql' | 'canvas'): void {
      act(() =>
        root.render(
          <MemoryRouter>
            <WorkbenchDocuments active={active} sql={<textarea />} canvas={<input />} />
          </MemoryRouter>
        )
      );
    }
    try {
      show('sql');
      const draft = host.querySelector('textarea')!;
      draft.value = 'private';
      show('canvas');
      expect(host.querySelector('textarea')).toBe(draft);
      session.scope = { ...session.scope, environmentId: 'prod' };
      show('canvas');
      expect(host.querySelector('textarea')).toBeNull();
      show('sql');
      expect(host.querySelector('textarea')?.value).toBe('');
      show('canvas');
      act(() =>
        useAuthorizationStore.getState().setUserPermissions(DEFAULT_USER_PERMISSIONS, 'user')
      );
      expect(host.querySelector('textarea')).toBeNull();
    } finally {
      act(() => root.unmount());
    }
  });
});
