/** Publish a scoped native tree with one Git compare-and-swap. */
import { createHash } from 'node:crypto';

import { isWorkspaceNativeModel } from '@dvt/contracts';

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
import type { LocalWorkspaceFileRepository } from './LocalWorkspaceFileRepository.js';
import { buildProjectTree, replaceModel } from './nativeGitTree.js';
import { buildWorkspaceScopeStorageKey } from './workspaceScopeStoragePath.js';

type Entries = Map<string, string>;

const sha = (value: string): string => createHash('sha256').update(value, 'utf8').digest('hex');
export const viewPath = /^views\/[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]{0,79}\.flow\.json$/u;

async function readViews(
  files: LocalWorkspaceFileRepository,
  scope: WorkspaceStorageScope
): Promise<Record<string, string>> {
  const views: Record<string, string> = {};
  let cursor: string | null = null;
  do {
    const page = await files.listDirectoryPage(scope, { directory: 'views', cursor });
    for (const path of page.entries) {
      if (viewPath.test(path)) views[path] = (await files.getFileContent(scope, path)).content;
    }
    cursor = page.nextCursor;
  } while (cursor);
  return views;
}

function projectNodes({ draft, scope }: NativeRevision): Entries {
  const entries: Entries = new Map();
  for (const document of draft.canvases?.length ? draft.canvases : [draft]) {
    const canvasId = document.canvas.id ?? draft.activeCanvasId;
    if (!canvasId) throw new InvalidWorkspacePathError('raven/project.json');
    for (const node of document.nodes) {
      const key = sha(JSON.stringify([canvasId, node.id]));
      const path = isWorkspaceNativeModel(node)
        ? 'models/' + key + '.model.json'
        : 'sources/' + key + '.json';
      const inputs = document.edges.filter((edge) => edge.targetId === node.id);
      entries.set(path, JSON.stringify({ version: 1, scope, canvasId, node, inputs }));
    }
  }
  return entries;
}

type CommitArgs = Readonly<{
  address: FileVersionAddress;
  input: CommitWorkspaceFileVersionInput;
  scope: WorkspaceStorageScope;
  files: LocalWorkspaceFileRepository;
}>;
export async function commitNativeFlow({
  address,
  input,
  scope,
  files,
}: CommitArgs): Promise<WorkspaceFileVersionCommitResult> {
  const record = await input.readNative?.();
  if (!record) throw new InvalidWorkspacePathError(input.path);
  if (buildWorkspaceScopeStorageKey(scope) !== buildWorkspaceScopeStorageKey(record.scope))
    throw new InvalidWorkspacePathError(input.path);
  if (sha(record.revision) !== input.expectedContentSha256) return { kind: 'conflict' };
  const entries = projectNodes(record);
  const path = input.path.slice('raven/'.length);
  const model = lookupProjection(entries, path);
  const { git, ref } = address;
  await git.initialize();
  const tip = await git.readRef(ref);
  const next = model
    ? await replaceModel(git, tip, path, model)
    : await buildProjectTree(git, entries, record, await readViews(files, scope));
  return publishWorkspaceTree({ address, input, tree: next, tip });
}

function lookupProjection(entries: Entries, path: string): string | undefined {
  if (path === 'project.json') return undefined;
  const node = entries.get(path);
  if (!node) throw new InvalidWorkspacePathError(path);
  return node;
}
