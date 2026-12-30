/** Build a new project tree without changing the branch or checking out files. */
import type { NativeRevision } from '../../application/ports/workspaceFileHistory.js';
import { InvalidWorkspacePathError } from '../../application/ports/workspaceFiles.js';

import type { LocalWorkspaceFileVersionGit } from './LocalWorkspaceFileVersionGit.js';

type Entries = Map<string, string>;
type Git = LocalWorkspaceFileVersionGit;
async function blob(git: Git, content: string): Promise<string> {
  if (Buffer.byteLength(content, 'utf8') > 2_000_000)
    throw new InvalidWorkspacePathError('raven/project.json');
  return (await git.run(['hash-object', '-w', '--stdin'], content)).trim();
}
async function tree(git: Git, entries: Entries): Promise<string> {
  const rows = Array.from(entries, ([name, descriptor]) => descriptor + '\t' + name + '\0');
  return (await git.run(['mktree', '-z'], rows.join(''))).trim();
}

async function readTree(git: Git, revision: string | null): Promise<Entries> {
  const entries: Entries = new Map();
  if (!revision) return entries;
  const listing = await git.run(['ls-tree', '-z', revision]);
  for (const row of listing.split('\0').filter(Boolean)) {
    const [descriptor, name] = row.split('\t');
    if (!name || !descriptor) throw new Error('Invalid Git tree');
    entries.set(name, descriptor);
  }
  return entries;
}

export async function replaceModel(
  git: Git,
  tip: string | null,
  path: string,
  content: string
): Promise<string> {
  const root = await readTree(git, tip);
  const models = await readTree(git, root.get('models')?.split(' ').at(-1) ?? null);
  models.set(path.slice('models/'.length), '100644 blob ' + (await blob(git, content)));
  root.set('models', '040000 tree ' + (await tree(git, models)));
  return tree(git, root);
}

export async function buildProjectTree(
  git: Git,
  entries: Entries,
  record: NativeRevision,
  views: Record<string, string>
): Promise<string> {
  const root: Entries = new Map();
  const groups = new Map<string, Entries>();
  for (const [path, content] of [...entries, ...Object.entries(views)]) {
    const [dir, name] = path.split('/');
    if (!dir || !name) throw new InvalidWorkspacePathError(path);
    const group = groups.get(dir) ?? new Map<string, string>();
    group.set(name, '100644 blob ' + (await blob(git, content)));
    groups.set(dir, group);
  }
  for (const [dir, group] of groups) root.set(dir, '040000 tree ' + (await tree(git, group)));
  const manifest = JSON.stringify({
    version: 1,
    scope: record.scope,
    revision: record.revision,
    draft: record.draft,
    views,
  });
  root.set('project.json', '100644 blob ' + (await blob(git, manifest)));
  return tree(git, root);
}
