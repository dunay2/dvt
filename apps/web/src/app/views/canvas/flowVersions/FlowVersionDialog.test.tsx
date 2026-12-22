// @vitest-environment jsdom
/** Exercise scoped Git review and the boundary with the real project snapshot importer. */
import { act } from 'react';
import { screen, fireEvent } from '@testing-library/dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sha256HexUtf8 } from '@dvt/crypto';
import { createAppServicesTestOverrides } from '../../../../testing/appServicesTestDoubles';
import { createMockSessionContextPort } from '../../../../testing/runsPortDoubles';
import {
  waitForReactQuery,
  withTestQueryClient,
  createTestQueryClient,
} from '../../../../testing/reactQueryHarness';
import { AppServicesProvider } from '../../../services/AppServicesContext';
import {
  DEFAULT_USER_PERMISSIONS,
  useAuthorizationStore,
} from '../../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { queryKeys } from '../../../queries/queryKeys';
import { nativeFlowPath, type FlowLayout } from '@dvt/contracts';
import { FlowVersionDialog } from './FlowVersionDialog';

const layout: FlowLayout = {
  viewport: { x: 50, y: 4, zoom: 0.8 },
  compact: true,
  files: false,
  settings: {
    palette: '#030303',
    gridColor: '#4899aa',
    gridSize: 15,
    gridVisible: true,
    snap: false,
    impact: false,
    columns: false,
  },
};
const canvas = { kind: 'graph', id: 'flow', title: 'Ventas' };
const active = { canvas, nodeIds: [], nodes: [], edges: [], nodePositions: {} };
const node = {
  id: 'a',
  kind: 'transform',
  name: 'Orders',
  role: 'transform',
  status: 'idle',
  pluginId: 'dvt',
  tags: [],
};
const flow = {
  canvas: { ...canvas, title: 'Prior', layout },
  nodeIds: ['a', 'b'],
  nodes: [node, { ...node, id: 'b', name: 'Totals' }],
  edges: [{ id: 'ab', sourceId: 'a', targetId: 'b', relation: 'lineage' }],
  nodePositions: { a: { x: 10, y: 15 }, b: { x: 392, y: 15 } },
};
const path = nativeFlowPath('flow');
const commitSha = 'b'.repeat(40);
const authority = {
  kind: 'resolved',
  binding: { authority: { kind: 'graph-draft' }, canvasId: 'flow' },
};
let mounted: Awaited<ReturnType<typeof withTestQueryClient>> | undefined;
afterEach(async () => {
  await mounted?.cleanup();
  mounted = undefined;
  useAuthorizationStore.setState(useAuthorizationStore.getInitialState());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
async function click(name: string): Promise<void> {
  await act(async () => screen.getByRole('button', { name }).click());
}

type Fixtures = Readonly<{
  command: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  onRestored: ReturnType<typeof vi.fn>;
  commitFileVersion: ReturnType<typeof vi.fn>;
  getFileHistory: ReturnType<typeof vi.fn>;
  refresh: (revision: string) => void;
}>;
async function mount(
  mode: 'save' | 'history' = 'history',
  options: { foreign?: boolean; writable?: boolean; commit?: boolean } = {}
): Promise<Fixtures> {
  // jsdom has no layout observer. Graph geometry is exercised in the browser.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  );
  const sessionContext = createMockSessionContextPort();
  const { tenantId, projectId, environmentId } = sessionContext.getWorkspaceScopeSnapshot();
  const scope = { tenantId, projectId: options.foreign ? 'elsewhere' : projectId, environmentId };
  const content = JSON.stringify({ version: 1, scope, flow });
  const command = vi.fn().mockResolvedValue('new-revision');
  const close = vi.fn();
  const onRestored = vi.fn();
  const commitFileVersion = vi.fn().mockResolvedValue({ kind: 'committed', commitSha });
  const getFileHistory = vi
    .fn()
    .mockResolvedValue([
      {
        commitSha,
        path,
        authorName: 'test',
        subject: 'Close sales',
        shortSha: 'bbbbbbb',
        authoredAt: '2026-01-01',
      },
    ]);
  const overrides = {
    ...createAppServicesTestOverrides(),
    sessionContext,
    workspaceFileHistoryQuery: {
      getDbtProjectGitStatus: vi.fn(),
      getFileHistory,
      getFileVersionContent: vi.fn().mockResolvedValue({ content, commitSha, path }),
    },
    workspaceFileVersionCommand: { commitFileVersion },
  };
  const client = createTestQueryClient();
  const key = queryKeys.workspace
    .forLayout([tenantId, projectId, environmentId].join('::'))
    .graphDraft();
  function refresh(revision: string): void {
    client.setQueryData(key, {
      authoringAuthority: authority,
      record: { draft: active, revision, savedAt: '2026-01-01' },
    });
  }
  refresh('r1');
  useApplicationLanguageStore.setState({ language: 'es' });
  useAuthorizationStore
    .getState()
    .setUserPermissions(
      {
        ...DEFAULT_USER_PERMISSIONS,
        canBrowseFiles: true,
        canSaveFiles: true,
        canPersistGraphDraft: true,
      },
      'test'
    );
  const target = { flowId: 'flow', title: 'Ventas' };
  const intent =
    mode === 'save'
      ? ({ ...target, kind: mode, layout } as const)
      : ({ ...target, kind: mode } as const);
  mounted = await withTestQueryClient(
    <AppServicesProvider overrides={overrides}>
      <FlowVersionDialog
        intent={intent}
        command={options.writable === false ? undefined : command}
        close={close}
        onRestored={onRestored}
        canCommit={options.commit !== false}
      />
    </AppServicesProvider>,
    client
  );
  return { command, close, onRestored, commitFileVersion, getFileHistory, refresh };
}

async function openVersion(): Promise<void> {
  await waitForReactQuery(
    () =>
      !!screen.queryByRole('button', { name: 'Abrir versión' }) &&
      !screen.getByRole('button', { name: 'Abrir versión' }).hasAttribute('disabled')
  );
  await click('Abrir versión');
}

describe('native Flow version dialog', () => {
  it('saves the project first and sends only the resulting revision and a trimmed message to Git', async () => {
    const { command, commitFileVersion, getFileHistory } = await mount('save');
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Mensaje del commit (opcional)'), {
        target: { value: '   cierre   ' },
      });
    });
    await click('Guardar Flow');
    expect(command).toHaveBeenCalledWith({ kind: 'save', flowId: 'flow', layout, revision: 'r1' });
    expect(commitFileVersion).toHaveBeenCalledWith({
      path,
      scope: expect.any(Object),
      message: 'cierre',
      expectedContentSha256: sha256HexUtf8('new-revision'),
    });
    expect(getFileHistory).not.toHaveBeenCalled();
  });
  it('can save the project without file access', async () => {
    const { command, commitFileVersion } = await mount('save', { commit: false });
    expect(screen.queryByRole('checkbox')).toBeNull();
    await click('Guardar Flow');
    expect(command).toHaveBeenCalledOnce();
    expect(commitFileVersion).not.toHaveBeenCalled();
  });
  it('does not claim to have committed a partial success or repeat the project change', async () => {
    const { command, commitFileVersion } = await mount('save');
    commitFileVersion.mockRejectedValueOnce(new Error('offline'));
    await click('Guardar Flow');
    expect(screen.getByRole('alert').textContent).toContain('guardado en el proyecto');
    await click('Reintentar commit');
    expect(command).toHaveBeenCalledOnce();
    expect(commitFileVersion).toHaveBeenCalledTimes(2);
  });
  it('opens the read-only graph and can leave without writing', async () => {
    const { command, commitFileVersion, close } = await mount();
    await openVersion();
    expect(screen.getAllByText('Orders').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Totals').length).toBeGreaterThan(0);
    expect(screen.getByText('Orders → Totals')).toBeTruthy();
    await click('Descartar');
    expect(command).not.toHaveBeenCalled();
    expect(commitFileVersion).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledOnce();
  });
  it('only replaces the inspected document after confirmation', async () => {
    const { command, commitFileVersion, onRestored } = await mount();
    await openVersion();
    await click('Sustituir Flow');
    expect(command).not.toHaveBeenCalled();
    await click('Confirmar sustitución');
    expect(command).toHaveBeenCalledWith({ kind: 'restore', flowId: 'flow', revision: 'r1', flow });
    expect(onRestored).toHaveBeenCalledWith('flow', 'new-revision');
    expect(commitFileVersion).not.toHaveBeenCalled();
  });
  it('does not replace a project that changed after opening', async () => {
    const { command, refresh } = await mount();
    await openVersion();
    await click('Sustituir Flow');
    await act(async () => refresh('newer'));
    await waitForReactQuery(() => !!screen.queryByText(/La revisión cambió/));
    expect(
      screen.queryByRole('button', { name: 'Confirmar sustitución' })?.hasAttribute('disabled') ??
        true
    ).toBe(true);
    expect(command).not.toHaveBeenCalled();
  });
  it('never applies an out-of-scope document', async () => {
    const { command } = await mount('history', { foreign: true });
    await waitForReactQuery(() => !!screen.queryByRole('alert'));
    expect(screen.queryByText('Orders')).toBeNull();
    expect(command).not.toHaveBeenCalled();
  });
  it('allows inspection without a write command', async () => {
    await mount('history', { writable: false });
    await openVersion();
    expect(screen.queryByRole('button', { name: 'Sustituir Flow' })).toBeNull();
  });
});
