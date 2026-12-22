// @vitest-environment jsdom
/** Exercise real Flow selection, permissions and workspace cache boundaries. */
import { sha256HexUtf8 } from '@dvt/crypto';
import { ReactFlowProvider } from '@xyflow/react';
import { act } from 'react';
import { screen, fireEvent, within } from '@testing-library/dom';
import { afterEach, expect, it, vi } from 'vitest';
import { createAppServicesTestOverrides } from '../../../../testing/appServicesTestDoubles';
import { createMockSessionContextPort } from '../../../../testing/runsPortDoubles';
import { waitForReactQuery, withTestQueryClient } from '../../../../testing/reactQueryHarness';
import {
  AppServicesProvider,
  type AppServicesProviderProps,
} from '../../../services/AppServicesContext';
import {
  DEFAULT_USER_PERMISSIONS,
  useAuthorizationStore,
} from '../../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { useCanvasCardDensity } from '../CanvasCardDensity';
import { FlowViewProject, FlowViewDensityContext, type ViewOwner } from './FlowViewProject';
import { FlowViewExplorer } from './FlowViewExplorer';
import { encodeFlowView } from './flowView';

const path = 'views/Sales.flow.json';
const deleteView = 'Delete view · Sales';
let mounted: Awaited<ReturnType<typeof withTestQueryClient>> | undefined;
afterEach(async () => {
  await mounted?.cleanup();
  mounted = undefined;
  useAuthorizationStore.setState(useAuthorizationStore.getInitialState());
  vi.restoreAllMocks();
});

function owner(): ViewOwner {
  return {
    panels: { activeCanvasId: 'a', canvasDocuments: [{ id: 'a' }, { id: 'b' }] },
    graph: {
      canvasPalette: '#112233',
      canvasGridColor: '#8899aa',
      gridSize: 20,
      canvasGridVisible: true,
      canvasSnapToGrid: false,
      nodesWithImpact: [{ id: 'one', position: { x: 1, y: 2 }, data: {} }],
    },
    graphCommands: { onNodesChange: vi.fn(), onViewportChange: vi.fn() },
    chromeState: { impactOverlayEnabled: false, columnLevelLineageEnabled: false },
    chromeCommands: {
      onToggleImpact: vi.fn(),
      onToggleColumns: vi.fn(),
      onToggleGridVisible: vi.fn(),
      onToggleSnapToGrid: vi.fn(),
      onCanvasPaletteChange: vi.fn(),
      onGridColorChange: vi.fn(),
      onGridSizeChange: vi.fn(),
    },
    onSelectCanvas: vi.fn(),
  };
}

function Explorer({ project }: Readonly<{ project: ViewOwner }>): React.JSX.Element {
  const density = useCanvasCardDensity(undefined);
  return (
    <ReactFlowProvider>
      <FlowViewProject owner={project}>
        <FlowViewDensityContext.Provider value={density}>
          <FlowViewExplorer query="" />
        </FlowViewDensityContext.Provider>
      </FlowViewProject>
    </ReactFlowProvider>
  );
}

type Fixtures = Readonly<{
  read: ReturnType<typeof vi.fn>;
  list: ReturnType<typeof vi.fn>;
  save: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  overrides: NonNullable<AppServicesProviderProps['overrides']>;
  content: string;
}>;
function files(canvasId: string): Fixtures {
  const sessionContext = createMockSessionContextPort();
  const scope = sessionContext.getWorkspaceScopeSnapshot();
  const content = encodeFlowView(
    scope,
    {
      canvasId,
      compact: true,
      files: true,
      viewport: { x: 100, y: -33, zoom: 0.6 },
      settings: {
        palette: '#112233',
        gridColor: '#8899aa',
        gridSize: 20,
        gridVisible: true,
        snap: false,
        impact: true,
        columns: false,
      },
    },
    [
      { id: 'one', position: { x: 10, y: 15 }, data: {} },
      { id: 'old', position: { x: 0, y: 0 }, data: {} },
    ]
  );
  const read = vi.fn().mockResolvedValue({ path, content, contentSha256: sha256HexUtf8(content) });
  const list = vi.fn().mockResolvedValue([
    { kind: 'file', path, name: 'Sales.flow.json' },
    { kind: 'file', path: 'operations/no.sql', name: 'no.sql' },
  ]);
  const save = vi.fn().mockRejectedValue(new Error('offline'));
  const remove = vi.fn().mockResolvedValue(undefined);
  const overrides = {
    ...createAppServicesTestOverrides(),
    sessionContext,
    workspaceFilesQuery: { getFileContent: read, listFiles: list },
    workspaceFileContentCommand: { saveFileContent: save },
    flowViewRemovalCommand: { deleteFlowView: remove },
  };
  return { read, list, save, remove, overrides, content };
}

async function mount(canvasId: string, write = false): Promise<Fixtures & { project: ViewOwner }> {
  useAuthorizationStore
    .getState()
    .setUserPermissions(
      { ...DEFAULT_USER_PERMISSIONS, canBrowseFiles: true, canSaveFiles: write },
      'test'
    );
  useApplicationLanguageStore.setState({ language: 'en' });
  const project = owner();
  const harness = files(canvasId);
  mounted = await withTestQueryClient(
    <AppServicesProvider overrides={harness.overrides}>
      <Explorer project={project} />
    </AppServicesProvider>
  );
  await waitForReactQuery(() => screen.queryByRole('button', { name: 'Sales' }) != null);
  return { ...harness, project };
}

async function click(name: string): Promise<void> {
  await act(async () => screen.getByRole('button', { name }).click());
}

it('opens a read-only view without modifying the project or recreating a removed model', async () => {
  const { project, read, save } = await mount('a');
  expect(read).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: deleteView })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save view' })).toBeNull();
  await click('Sales');
  expect(project.graphCommands.onNodesChange).toHaveBeenCalledWith([
    { id: 'one', type: 'position', position: { x: 10, y: 15 } },
  ]);
  expect(project.graphCommands.onViewportChange).toHaveBeenCalledWith({
    x: 100,
    y: -33,
    zoom: 0.6,
  });
  expect(project.chromeCommands.onToggleImpact).toHaveBeenCalledOnce();
  expect(save).not.toHaveBeenCalled();
});

it('routes another document through the guarded selection before changing anything', async () => {
  const { project } = await mount('b');
  await click('Sales');
  expect(project.onSelectCanvas).toHaveBeenCalledWith('b', expect.any(Function));
  expect(project.graphCommands.onNodesChange).not.toHaveBeenCalled();
});

it('keeps the name available on failure and updates only the version that was opened', async () => {
  const { save, content } = await mount('a', true);
  await click('Sales');
  await click('Save view');
  const dialog = within(screen.getByRole('dialog'));
  await act(async () => {
    fireEvent.click(dialog.getByRole('button', { name: 'Update view' }));
  });
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      path,
      expectedRevision: { kind: 'content_sha256', value: sha256HexUtf8(content) },
    })
  );
  expect(dialog.getByRole('alert').textContent).toContain('Could not');
  expect(dialog.getByLabelText('View name')).toHaveProperty('value', 'Sales');
});

it('refuses obsolete documents and unconfirmed content without disturbing the current Flow', async () => {
  const { project, read } = await mount('removed');
  await click('Sales');
  expect(screen.getByRole('status').textContent).toContain('no longer available');
  read.mockResolvedValueOnce({ path, content: '{}', contentSha256: 'unconfirmed' });
  await click('Sales');
  expect(screen.getByRole('status').textContent).toContain('Could not');
  expect(project.onSelectCanvas).not.toHaveBeenCalled();
  expect(project.graphCommands.onViewportChange).not.toHaveBeenCalled();
});

it('reads the scoped copy before consent and removes exactly that revision on confirmation', async () => {
  const { project, list, read, content, remove } = await mount('b', true);
  await click(deleteView);
  expect(read).toHaveBeenCalledWith(path);
  expect(screen.getByRole('alertdialog').textContent).toContain('Git');
  await click('Cancel');
  expect(remove).not.toHaveBeenCalled();
  await click(deleteView);
  list.mockResolvedValue([]);
  await click('Delete');
  expect(remove).toHaveBeenCalledExactlyOnceWith({
    path,
    digest: sha256HexUtf8(content),
    scope: expect.anything(),
  });
  await waitForReactQuery(() => screen.queryByRole('button', { name: 'Sales' }) === null);
  expect(project.onSelectCanvas).not.toHaveBeenCalled();
  expect(project.graphCommands.onViewportChange).not.toHaveBeenCalled();
  expect(screen.queryByRole('alertdialog')).toBeNull();
});
it('refuses to delete an unseen change to the open copy', async () => {
  const { content, read, remove } = await mount('a', true);
  await click('Sales');
  const next = content + ' ';
  read.mockResolvedValue({ path, content: next, contentSha256: sha256HexUtf8(next) });
  await click(deleteView);
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('changed');
  expect(remove).not.toHaveBeenCalled();
});
it('revokes consent when the writer loses access', async () => {
  const { remove } = await mount('a', true);
  await click(deleteView);
  const old = screen.getByRole('button', { name: 'Delete' });
  await act(async () =>
    useAuthorizationStore
      .getState()
      .setUserPermissions(
        { ...DEFAULT_USER_PERMISSIONS, canBrowseFiles: true, canSaveFiles: false },
        'test'
      )
  );
  expect(screen.queryByRole('alertdialog')).toBeNull();
  old.click();
  expect(remove).not.toHaveBeenCalled();
});
it('leaves the view available and the dialog actionable on a failed receipt', async () => {
  const { remove, list } = await mount('a', true);
  remove.mockRejectedValue(new Error('network'));
  await click(deleteView);
  await click('Delete');
  expect(screen.getByRole('alert').textContent).toContain('Could not');
  expect(list).toHaveBeenCalledTimes(1);
  await click('Cancel');
  expect(screen.getByRole('button', { name: 'Sales' })).toBeTruthy();
});
