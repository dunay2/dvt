// @vitest-environment jsdom
import { fireEvent, within } from '@testing-library/dom';
import { act, useContext } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuthorizationStore, DEFAULT_USER_PERMISSIONS } from '../../stores/authorizationStore';
import { retainedFilePaths } from '../../views/code/ProjectFileTabs';
import { WorkbenchDocuments } from './WorkbenchDocuments';
import { DocumentForeground, WorkbenchActivation } from './workbenchContext';
import { CanvasWorkspaceModelTabs } from '../../views/canvas/CanvasWorkspaceModelTabs';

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
vi.mock('../../services/AppServicesContext', () => ({
  useSessionContext: () => session,
  useOptionalShellFeedback: () => null,
}));
const initial = useAuthorizationStore.getState();
afterEach(() => {
  useAuthorizationStore.setState(initial);
  vi.unstubAllGlobals();
});

describe('retained workbench documents', () => {
  it('reveals only the confirmed Canvas from SQL and ignores a superseded request', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const host = document.createElement('div');
    const root = createRoot(host);
    const select = vi.fn<(id: string, accepted?: () => void) => void>();
    function Documents(): JSX.Element {
      const { pathname } = useLocation();
      const activate = useContext(WorkbenchActivation);
      return (
        <>
          <button onClick={() => activate('sql')}>{pathname}</button>
          <DocumentForeground.Provider value={false}>
            <CanvasWorkspaceModelTabs
              canvasTitle="Orders"
              documentNavigation={{
                activeId: 'orders',
                canvasDocuments: [{ id: 'sales', title: 'Sales', kind: 'transformation' }],
                onSelectCanvas: select,
              }}
            />
          </DocumentForeground.Provider>
        </>
      );
    }
    try {
      act(() =>
        root.render(
          <MemoryRouter initialEntries={['/sql']}>
            <WorkbenchDocuments active="sql" sql={<Documents />} canvas={null} />
          </MemoryRouter>
        )
      );
      const controls = within(host);
      const sales = controls.getByRole('tab', { name: 'Sales' });
      const route = controls.getByRole('button', { name: '/sql' });
      act(() => {
        fireEvent.mouseDown(sales);
      });
      expect(select).toHaveBeenCalledWith('sales', expect.any(Function));
      expect(route.textContent).toBe('/sql');
      act(() => {
        fireEvent.click(route);
      });
      act(() => select.mock.lastCall?.[1]?.());
      expect(route.textContent).toBe('/sql');
      act(() => {
        fireEvent.mouseDown(sales);
      });
      act(() => select.mock.lastCall?.[1]?.());
      expect(route.textContent).toBe('/canvas');
    } finally {
      act(() => root.unmount());
    }
  });

  it('does not deliver selection to a route whose document was not admitted', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const host = document.createElement('div');
    const root = createRoot(host);
    const select = vi.fn();
    function Sheet(): JSX.Element {
      const activate = useContext(WorkbenchActivation);
      return <button onClick={() => activate('canvas', select)}>{useLocation().pathname}</button>;
    }
    try {
      act(() =>
        root.render(
          <MemoryRouter initialEntries={['/sql']}>
            <WorkbenchDocuments active="sql" sql={<Sheet />} canvas={null} />
          </MemoryRouter>
        )
      );
      const button = within(host).getByRole('button', { name: '/sql' });
      act(() => {
        fireEvent.click(button);
      });
      expect(button.textContent).toBe('/canvas');
      expect(select).not.toHaveBeenCalled();
    } finally {
      act(() => root.unmount());
    }
  });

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
      const strip = host.querySelector('[data-slot="workbench-document-strip"]');
      expect(strip).not.toBeNull();
      const draft = host.querySelector('textarea')!;
      draft.value = 'private';
      show('canvas');
      expect(host.querySelector('textarea')).toBe(draft);
      expect(host.querySelector('[data-slot="workbench-document-strip"]')).toBe(strip);
      expect(host.querySelectorAll('[data-slot="canvas-new"]')).toHaveLength(1);
      const canvas = host.querySelector('input')!;
      show('sql');
      const pane = canvas.closest('[data-document="canvas"]')!;
      expect(pane.hasAttribute('inert')).toBe(true);
      expect(pane.getAttribute('aria-hidden')).toBe('true');
      expect((pane as HTMLElement).style.display).toBe('flex');
      show('canvas');
      expect(host.querySelector('input')).toBe(canvas);
      expect(pane.hasAttribute('inert')).toBe(false);
      expect(pane.getAttribute('aria-hidden')).toBeNull();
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
