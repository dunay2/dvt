// @vitest-environment jsdom
/** Exercise scoped Git review and the boundary with the real project snapshot importer. */
import { act } from 'react';
import { screen, fireEvent } from '@testing-library/dom';
import { afterEach, expect, it, vi } from 'vitest';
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
import { canvasProjectSnapshot } from '../canvasProjectSnapshot';
import { modelPath } from './modelVersion';
import { ModelVersions, ModelVersionButton } from './ModelVersions';

vi.mock('../../../components/monaco/MonacoDiffViewer', () => ({
  MonacoDiffViewer: ({ original, modified }: Readonly<{ original: string; modified: string }>) => (
    <output aria-label="Diff">
      {original}
      {modified}
    </output>
  ),
}));

const node = {
  id: 'one',
  name: 'Orders',
  role: 'transform',
  kind: 'transform',
  pluginId: 'dvt',
  status: 'idle',
  tags: [],
};
const draft = {
  canvas: { kind: 'graph', id: 'flow', title: 'Sales' },
  nodeIds: ['one'],
  nodePositions: { one: { x: 1, y: 2 } },
  nodes: [node],
  edges: [],
};
const path = modelPath('flow', 'one');
const commitSha = 'a'.repeat(40);
const authority = {
  kind: 'resolved',
  binding: { authority: { kind: 'graph-draft' }, canvasId: 'flow' },
};
let mounted: Awaited<ReturnType<typeof withTestQueryClient>> | undefined;
afterEach(async () => {
  await mounted?.cleanup();
  mounted = undefined;
  useAuthorizationStore.setState(useAuthorizationStore.getInitialState());
  vi.restoreAllMocks();
});
async function click(name: string): Promise<void> {
  await act(async () => screen.getByRole('button', { name }).click());
}
function contents(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}
type Fixtures = Readonly<{
  commitFileVersion: ReturnType<typeof vi.fn>;
  onImportProjectSnapshotFile: ReturnType<typeof vi.fn>;
  refresh: (revision: string) => void;
}>;
async function mount(): Promise<Fixtures> {
  const sessionContext = createMockSessionContextPort();
  const { tenantId, projectId, environmentId } = sessionContext.getWorkspaceScopeSnapshot();
  const scope = { tenantId, projectId, environmentId };
  const content = JSON.stringify({
    version: 1,
    scope,
    canvasId: 'flow',
    node: { ...node, name: 'Previous' },
    inputs: [],
  });
  const commitFileVersion = vi.fn().mockResolvedValue({ kind: 'committed', commitSha });
  const onImportProjectSnapshotFile = vi.fn();
  const overrides = {
    ...createAppServicesTestOverrides(),
    sessionContext,
    workspaceFileHistoryQuery: {
      getFileHistory: vi
        .fn()
        .mockResolvedValue([
          {
            commitSha,
            path,
            authorName: 'test',
            subject: 'Previous orders',
            shortSha: 'aaaaaaa',
            authoredAt: '2026-01-01',
          },
        ]),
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
      record: { draft, revision, savedAt: '2026-01-01' },
    });
  }
  useApplicationLanguageStore.setState({ language: 'en' });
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
  mounted = await withTestQueryClient(
    <AppServicesProvider overrides={overrides}>
      <ModelVersions
        state={{
          canExportProjectSnapshot: true,
          canImportProjectSnapshot: true,
          draftStatusState: {
            tone: 'neutral',
            label: 'Saved',
            persistence: 'durable',
            showReloadAction: false,
          },
        }}
        commands={{ onImportProjectSnapshotFile }}
        canvasId="flow"
      >
        <ModelVersionButton id="one" label="Orders" />
      </ModelVersions>
    </AppServicesProvider>,
    client
  );
  refresh('r1');
  await click('Versions of Orders');
  await waitForReactQuery(() => !!screen.queryByText('Prepare draft'));
  return { commitFileVersion, onImportProjectSnapshotFile, refresh };
}
it('commits only the confirmed revision and trimmed message', async () => {
  const { commitFileVersion } = await mount();
  await act(async () => {
    fireEvent.change(screen.getByLabelText('Commit message (optional)'), {
      target: { value: '  Sales  ' },
    });
  });
  await click('Create commit');
  await waitForReactQuery(() => !!screen.queryByText('Commit created'));
  expect(commitFileVersion).toHaveBeenCalledWith({
    scope: expect.any(Object),
    path,
    expectedContentSha256: sha256HexUtf8('r1'),
    message: 'Sales',
  });
});
it('reviews and discards without saving, then imports a valid candidate only after confirmation', async () => {
  const { onImportProjectSnapshotFile: apply } = await mount();
  await click('Prepare draft');
  expect(screen.getByLabelText('Diff').textContent).toContain('Previous');
  await click('Discard draft');
  expect(apply).not.toHaveBeenCalled();
  await click('Prepare draft');
  await click('Apply to project');
  expect(apply).toHaveBeenCalledTimes(1);
  const result = canvasProjectSnapshot.validateImport(await contents(apply.mock.calls[0]![0]));
  expect(result).toMatchObject({ snapshot: { draft: { nodes: [{ name: 'Previous' }] } } });
});
it('does not apply against a new baseline', async () => {
  const { refresh, onImportProjectSnapshotFile: apply } = await mount();
  await click('Prepare draft');
  await act(async () => refresh('r2'));
  await waitForReactQuery(() => !!screen.queryByText(/revision changed/i));
  await click('Apply to project');
  expect(apply).not.toHaveBeenCalled();
});
