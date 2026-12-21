/** Compare saved paths with a Git tree and build a new tree using a disposable index. */
import type { DbtProjectChange } from '../../application/ports/dbtProjectGit.js';

import type { DbtGitSource } from './dbtGitSource.js';
import type { LocalWorkspaceFileVersionGit } from './LocalWorkspaceFileVersionGit.js';

type Blobs = ReadonlyMap<string, string>;

async function hashFiles(
  git: LocalWorkspaceFileVersionGit,
  source: DbtGitSource,
  write: boolean
): Promise<Blobs> {
  const { entries } = source.revision;
  const paths = entries.map((file) => './' + file.path + '\n').join('');
  const hashes = await git.run(
    [
      '-C',
      source.directory,
      'hash-object',
      '--no-filters',
      '--stdin-paths',
      ...(write ? ['-w'] : []),
    ],
    paths
  );
  const ids = hashes.trim().split(/\r?\n/);
  if (
    ids.length !== entries.length ||
    ids.some((id) => !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id))
  )
    throw new Error('Git did not identify every selected dbt file.');
  return new Map(entries.map(({ path }, index) => [path, ids[index]!]));
}

async function treeBlobs(git: LocalWorkspaceFileVersionGit, head: string): Promise<Blobs> {
  const listing = await git.run(['ls-tree', '-rz', '--full-tree', head]);
  const files = new Map<string, string>();
  for (const entry of listing.split('\0')) {
    if (!entry) continue;
    const [metadata, file] = entry.split('\t');
    const blob = metadata?.split(' ')[2];
    if (!file || !blob) throw new Error('Invalid git tree entry.');
    files.set(file, blob);
  }
  return files;
}
function changeKind(
  saved: string | undefined,
  committed: string | undefined
): DbtProjectChange['kind'] | null {
  if (saved === committed) return null;
  if (!saved) return 'deleted';
  return committed ? 'modified' : 'added';
}

function changedFiles(saved: Blobs, committed: Blobs): DbtProjectChange[] {
  const changes: DbtProjectChange[] = [];
  const files = new Set([...saved.keys(), ...committed.keys()]);
  for (const path of files) {
    const kind = changeKind(saved.get(path), committed.get(path));
    if (kind) changes.push({ path, kind });
  }
  return changes.sort((a, b) => a.path.localeCompare(b.path));
}
export async function reviewDbtTree(
  git: LocalWorkspaceFileVersionGit,
  source: DbtGitSource,
  head: string | null
): Promise<DbtProjectChange[]> {
  if (!head) return source.revision.entries.map(({ path }) => ({ path, kind: 'added' }));
  const [saved, committed] = await Promise.all([
    hashFiles(git, source, false),
    treeBlobs(git, head),
  ]);
  return changedFiles(saved, committed);
}
export async function writeDbtTree(
  git: LocalWorkspaceFileVersionGit,
  source: DbtGitSource
): Promise<string> {
  const index = git.usingIndex(source.indexFile);
  const blobs = await hashFiles(index, source, true);
  const input = Array.from(blobs, ([file, id]) => `100644 ${id}\t${file}\0`).join('');
  await index.run(['update-index', '-z', '--index-info'], input);
  return (await index.run(['write-tree'])).trim();
}
