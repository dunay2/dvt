/** Validate project-level review, Git history and scope isolation against a real bare repository. */
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { afterEach, beforeEach, expect, it } from 'vitest';

import type { DbtProjectGitStatus } from '../../../src/application/ports/dbtProjectGit.js';
import type { CommitWorkspaceFileVersionInput } from '../../../src/application/ports/workspaceFileHistory.js';
import { InvalidWorkspacePathError } from '../../../src/application/ports/workspaceFiles.js';
import { LocalWorkspaceFileHistoryRepository } from '../../../src/infrastructure/workspaceFiles/LocalWorkspaceFileHistoryRepository.js';
import { LocalWorkspaceFileRepository } from '../../../src/infrastructure/workspaceFiles/LocalWorkspaceFileRepository.js';
import { resolveWorkspaceScopeStorageRoot } from '../../../src/infrastructure/workspaceFiles/workspaceScopeStoragePath.js';

const scope = { tenantId: 'tenant', projectId: 'dbt', environmentId: 'dev' };
const sales = { ...scope, dbtProjectRoot: 'sales' };
const config = 'sales/dbt_project.yml';
const model = 'sales/models/ventas.sql';
const contents = 'select 1 as "envío"\r\n';
let root: string;
let work: string;
let repo: LocalWorkspaceFileHistoryRepository;

async function save(file: string, content: string): Promise<void> {
  const local = path.join(work, file);
  await mkdir(path.dirname(local), { recursive: true });
  await writeFile(local, content);
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'dvt-dbt-project-git-'));
  work = resolveWorkspaceScopeStorageRoot(root, scope);
  repo = new LocalWorkspaceFileHistoryRepository({ root, maxEntries: 1 });
  await save(config, "name: sales\nversion: '1.0'\npackages-install-path: vendor\n");
  await save(model, contents);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function review(file = config): Promise<DbtProjectGitStatus> {
  return repo.getDbtProjectGitStatus(scope, file);
}
function command(status: DbtProjectGitStatus, file = config): CommitWorkspaceFileVersionInput {
  return {
    path: file,
    expectedContentSha256: status.contentSha256,
    dbtProject: { expectedHead: status.head },
    author: 'Ana',
    message: 'Ventas y márgenes',
  };
}
async function commit(status: DbtProjectGitStatus, file = config): Promise<string> {
  const result = await repo.commitFileVersion(scope, command(status, file));
  if (result.kind !== 'committed') throw new Error('Expected a new commit');
  return result.commitSha;
}
async function git(...args: string[]): Promise<string> {
  const versions = path.join(root, 'versions');
  const archives = await readdir(versions);
  expect(archives).toHaveLength(1);
  const { stdout } = await promisify(execFile)('git', [
    '--git-dir=' + path.join(versions, archives[0]!),
    ...args,
  ]);
  return stdout.trim();
}

it('reviews only the saved authored project and creates one real root-relative main on confirmation', async () => {
  for (const file of [
    'vendor/dep/models/x.sql',
    'target/compiled.sql',
    'models/profiles.yml',
    'logs/t.sql',
    '.git/config',
    'models/.env',
    'other/models/out.sql',
  ])
    await save('sales/' + file, 'not versioned');
  await save('sales/package-lock.yml', 'packages: []');
  await save('sales/macros/a b.sql', '-- ñ');
  const status = await review();
  const names = ['dbt_project.yml', 'macros/a b.sql', 'models/ventas.sql', 'package-lock.yml'];
  expect(status).toEqual({
    head: null,
    branch: 'main',
    contentSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
    files: 4,
    changes: names.map((file) => ({ path: file, kind: 'added' })),
  });
  expect(await readdir(root)).toEqual(['scopes']);
  const sha = await commit(status);
  expect(await git('symbolic-ref', 'HEAD')).toBe('refs/heads/main');
  expect(await git('ls-tree', '-r', '--name-only', 'HEAD')).toBe(names.join('\n'));
  expect(await git('remote')).toBe('');
  expect(await review()).toEqual({ ...status, head: sha, changes: [] });
  expect(await repo.commitFileVersion(scope, command(status))).toEqual({
    kind: 'committed',
    commitSha: sha,
    deduplicated: true,
  });
  expect(await git('rev-list', '--count', 'HEAD')).toBe('1');
  expect(await repo.listFileHistory(sales, model)).toMatchObject([
    { commitSha: sha, path: model, authorName: 'Ana', subject: 'Ventas y márgenes' },
  ]);
  expect(await repo.getFileVersionContent(sales, model, sha)).toBe(contents);
  expect(await repo.listFileHistory(scope, model)).toEqual([]);
});

it('supports Git objects below a long scoped runtime path', async () => {
  const nested = path.join(root, 'selected-closure-'.repeat(6));
  work = resolveWorkspaceScopeStorageRoot(nested, scope);
  repo = new LocalWorkspaceFileHistoryRepository({ root: nested });
  await save(config, 'name: sales');
  await save(model, contents);
  const sha = await commit(await review());
  expect(await repo.getFileVersionContent(sales, model, sha)).toBe(contents);
  expect((await review()).changes).toEqual([]);
});

it('tracks edits, deletion and pagination for the selected file without mixing project changes', async () => {
  const first = await commit(await review());
  await save('sales/models/stock.sql', 'select 2');
  await commit(await review());
  await save(model, 'select 3');
  await unlink(path.join(work, 'sales/models/stock.sql'));
  const update = await review();
  expect(update.changes).toEqual([
    { path: 'models/stock.sql', kind: 'deleted' },
    { path: 'models/ventas.sql', kind: 'modified' },
  ]);
  const last = await commit(update);
  expect(await repo.listFileHistory(sales, model)).toMatchObject([{ commitSha: last }]);
  expect(await repo.listFileHistory(sales, model, last)).toMatchObject([{ commitSha: first }]);
  expect(await repo.listFileHistory(sales, config)).toMatchObject([{ commitSha: first }]);
  expect(await repo.getFileVersionContent(sales, 'sales/models/stock.sql', last)).toBeNull();
  expect(await repo.getFileVersionContent(sales, model, first)).toBe(contents);
});

it('rejects source drift before initialization and a stale branch even after restoring the old files', async () => {
  const initial = await review();
  await save('sales/macros/a.sql', '-- changed');
  expect(await repo.commitFileVersion(scope, command(initial))).toEqual({ kind: 'conflict' });
  expect(await readdir(root)).toEqual(['scopes']);
  const sha = await commit(await review());
  await unlink(path.join(work, 'sales/macros/a.sql'));
  expect(await repo.commitFileVersion(scope, command(initial))).toEqual({ kind: 'conflict' });
  expect((await review()).head).toBe(sha);
});

it('selects the whole project beyond a listing page and keeps parallel confirmations idempotent', async () => {
  for (let page = 0; page < 6; page++) {
    await Promise.all(
      Array.from({ length: 85 }, async (_, index) =>
        save('sales/seeds/items_' + page + '_' + index + '.csv', 'sku\n1')
      )
    );
  }
  const [project] = await new LocalWorkspaceFileRepository({ root, maxListedFiles: 3 }).listFiles(
    scope
  );
  expect(project?.children?.map((entry) => entry.path)).toEqual([
    'sales/models',
    'sales/seeds',
    config,
  ]);
  expect(project?.children?.[1]?.children).toHaveLength(1);
  const status = await review();
  expect(status.files).toBe(512);
  const versions = await Promise.all([commit(status), commit(status)]);
  expect(versions[1]).toBe(versions[0]);
  expect(await git('ls-tree', '-r', '--name-only', 'HEAD', 'seeds/items_5_84.csv')).toBe(
    'seeds/items_5_84.csv'
  );
}, 30000);

it('keeps the workspace root, other projects and environments separate', async () => {
  const sha = await commit(await review());
  const file = 'dbt_project.yml';
  await save(file, 'name: inventory');
  const home = await commit(await review(file), file);
  expect(await repo.getFileVersionContent({ ...scope, dbtProjectRoot: '.' }, file, home)).toBe(
    'name: inventory'
  );
  expect(await repo.getFileVersionContent(sales, model, home)).toBeNull();
  expect(await repo.listFileHistory({ ...sales, environmentId: 'qa' }, model)).toEqual([]);
  expect(await repo.getFileVersionContent({ ...sales, tenantId: 'other' }, model, sha)).toBeNull();
  await expect(repo.listFileHistory(sales, model, home)).rejects.toThrow(InvalidWorkspacePathError);
  await expect(repo.getFileVersionContent(sales, 'salesford/dbt_project.yml', sha)).rejects.toThrow(
    InvalidWorkspacePathError
  );
  expect((await review()).head).toBe(sha);
});

it.each([
  'sales/../dbt_project.yml',
  'sales%2Fdbt_project.yml',
  'sales/profiles.yml',
  'sales/models/ventas.sql',
  'sales\\dbt_project.yml',
  'sales/.git/dbt_project.yml',
])('rejects unsafe configuration %s', async (file) => {
  await expect(review(file)).rejects.toThrow(InvalidWorkspacePathError);
});

it('does not silently omit unsupported sources or follow a linked directory', async () => {
  const py = 'sales/models/model.py';
  await save(py, 'pass');
  await expect(review()).rejects.toThrow(InvalidWorkspacePathError);
  await unlink(path.join(work, py));
  await symlink(path.join(work, 'sales/models'), path.join(work, 'sales/macros'), 'junction');
  await expect(review()).rejects.toThrow();
  expect(await readdir(root)).toEqual(['scopes']);
});
