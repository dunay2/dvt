/** The external dbt change is confined to the selected closure's disposable project. */
import { mkdtemp, mkdir, writeFile, readFile, symlink, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { it, beforeEach, afterEach, expect } from 'vitest';

import { syncDbtPythonModel } from '../../cypress/node/dbtProjectRevision';

const schema = 'dvt_live_selected_closure_1234_567';
let root: string;
let web: string;
let scopes: string;
let models: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'raven-dbt-revision-'));
  web = path.join(root, 'apps', 'web');
  scopes = path.join(
    root,
    '.dvt',
    'live-proofs',
    'selected-closure',
    schema,
    'workspace-files',
    'scopes'
  );
  models = path.join(scopes, 'a'.repeat(64), 'python_compatibility', 'models');
  await mkdir(web, { recursive: true });
  await mkdir(models, { recursive: true });
  await writeFile(path.join(models, 'qa_sql_base.sql'), 'select 42 as answer');
});
afterEach(async () => rm(root, { recursive: true, force: true }));

it('creates exactly the fixed reference and refuses to replace it', async () => {
  await syncDbtPythonModel(web, schema);
  const target = path.join(models, 'qa_python.py');
  expect(await readFile(target, 'utf8')).toContain('dbt.ref("qa_sql_base")');
  await expect(syncDbtPythonModel(web, schema)).rejects.toThrow();
  expect(await readdir(models)).toHaveLength(2);
});

it.each(['dev', '../' + schema, undefined])('refuses another runtime %s', async (other) => {
  await expect(syncDbtPythonModel(web, other)).rejects.toThrow(/schema/);
  expect(await readdir(models)).toEqual(['qa_sql_base.sql']);
});

it('refuses ambiguous workspace copies', async () => {
  const other = path.join(scopes, 'b'.repeat(64), 'python_compatibility', 'models');
  await mkdir(other, { recursive: true });
  await writeFile(path.join(other, 'qa_sql_base.sql'), 'select 42 as answer');
  await expect(syncDbtPythonModel(web, schema)).rejects.toThrow(/one project/);
  expect(await readdir(other)).toEqual(['qa_sql_base.sql']);
});

it('refuses a link out of the selected workspace', async () => {
  await rm(models, { recursive: true });
  await writeFile(path.join(web, 'qa_sql_base.sql'), 'select 42 as answer');
  await symlink(web, models, process.platform === 'win32' ? 'junction' : 'dir');
  await expect(syncDbtPythonModel(web, schema)).rejects.toThrow();
  expect(await readdir(web)).toEqual(['qa_sql_base.sql']);
});
