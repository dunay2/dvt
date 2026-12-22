/** Publish a scoped native tree with one Git compare-and-swap. */
import { createHash } from 'node:crypto';

import {
  FlowDocumentV1Schema,
  nativeFlowPath,
  isWorkspaceNativeModel,
  type WorkspaceGraphAuthoringCanvasWorkspace,
} from '@dvt/contracts';

import type {
  CommitWorkspaceFileVersionInput,
  NativeRevision,
  WorkspaceFileVersionCommitResult,
} from '../../application/ports/workspaceFileHistory.js';
import {
  InvalidWorkspacePathError,
  type WorkspaceStorageScope,
} from '../../application/ports/workspaceFiles.js';

import { publishWorkspaceTree, type FileVersionAddress } from './commitWorkspaceFileBlob.js';
import { buildProjectTree, replaceNativeEntry } from './nativeGitTree.js';
import { buildWorkspaceScopeStorageKey } from './workspaceScopeStoragePath.js';

type Entries = Map<string, string>;

const sha = (value: string): string => createHash('sha256').update(value, 'utf8').digest('hex');

function flowProjection(
  draft: NativeRevision['draft']
): readonly WorkspaceGraphAuthoringCanvasWorkspace[] {
  if (draft.canvases?.length) return draft.canvases;
  const { canvas, nodeIds, nodePositions, nodes, edges } = draft;
  const id = canvas.id ?? draft.activeCanvasId;
  if (!id) throw new InvalidWorkspacePathError('raven/project.json');
  return [{ canvas: { ...canvas, id }, nodeIds, nodePositions, nodes, edges }];
}

function appendNodes(
  entries: Entries,
  scope: NativeRevision['scope'],
  flow: WorkspaceGraphAuthoringCanvasWorkspace
): void {
  const canvasId = flow.canvas.id;
  for (const node of flow.nodes) {
    const key = sha(JSON.stringify([canvasId, node.id]));
    const path = isWorkspaceNativeModel(node)
      ? 'models/' + key + '.model.json'
      : 'sources/' + key + '.json';
    const inputs = flow.edges.filter((edge) => edge.targetId === node.id);
    entries.set(path, JSON.stringify({ version: 1, scope, canvasId, node, inputs }));
  }
}

function projectEntries({ draft, scope }: NativeRevision, requested: string): Entries {
  const entries: Entries = new Map();
  for (const flow of flowProjection(draft)) {
    const path = nativeFlowPath(flow.canvas.id).slice('raven/'.length);
    if (requested === 'project.json' || requested === path) {
      entries.set(path, JSON.stringify(FlowDocumentV1Schema.parse({ version: 1, scope, flow })));
    }
    if (!requested.startsWith('flows/')) appendNodes(entries, scope, flow);
  }
  return entries;
}

type CommitArgs = Readonly<{
  address: FileVersionAddress;
  input: CommitWorkspaceFileVersionInput;
  scope: WorkspaceStorageScope;
}>;
export async function commitNativeFlow({
  address,
  input,
  scope,
}: CommitArgs): Promise<WorkspaceFileVersionCommitResult> {
  const record = await input.readNative?.();
  if (!record) throw new InvalidWorkspacePathError(input.path);
  if (buildWorkspaceScopeStorageKey(scope) !== buildWorkspaceScopeStorageKey(record.scope))
    throw new InvalidWorkspacePathError(input.path);
  if (sha(record.revision) !== input.expectedContentSha256) return { kind: 'conflict' };
  const path = input.path.slice('raven/'.length);
  const entries = projectEntries(record, path);
  const projection = lookupProjection(entries, path);
  const { git, ref } = address;
  await git.initialize();
  const tip = await git.readRef(ref);
  const next = projection
    ? await replaceNativeEntry(git, tip, path, projection)
    : await buildProjectTree(git, entries, record);
  return publishWorkspaceTree({ address, input, tree: next, tip });
}

function lookupProjection(entries: Entries, path: string): string | undefined {
  if (path === 'project.json') return undefined;
  const node = entries.get(path);
  if (!node) throw new InvalidWorkspacePathError(path);
  return node;
}
