/** Exercise one external file change without extending Raven's file upload permissions. */
import { readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const example = [
  'def model(dbt, session):',
  '    dbt.config(materialized="table")',
  '    return dbt.ref("qa_sql_base")',
  '',
].join('\n');

async function verifiedPath(file: string): Promise<string> {
  const actual = await realpath(file);
  if (actual !== file) throw new Error('The proof requires an unlinked workspace');
  return actual;
}

async function resolveTestProject(scopes: string): Promise<string> {
  const matches: string[] = [];
  for (const scope of await readdir(scopes)) {
    if (!/^[a-f0-9]{64}$/u.test(scope)) continue;
    const directory = await verifiedPath(join(scopes, scope));
    if ((await readdir(directory)).includes('python_compatibility')) {
      matches.push(join(directory, 'python_compatibility', 'models'));
    }
  }
  if (matches.length !== 1)
    throw new Error('Expected exactly one project in the disposable workspace');
  return verifiedPath(matches[0]!);
}

export async function syncDbtPythonModel(projectRoot: string, schema: unknown): Promise<null> {
  if (typeof schema !== 'string' || !/^dvt_live_selected_closure_[0-9]+_[0-9]+$/u.test(schema)) {
    throw new Error('Missing selected-closure schema');
  }
  const repo = await realpath(resolve(projectRoot, '../..'));
  const scopes = await verifiedPath(
    join(repo, '.dvt', 'live-proofs', 'selected-closure', schema, 'workspace-files', 'scopes')
  );
  const models = await resolveTestProject(scopes);
  const marker = await verifiedPath(join(models, 'qa_sql_base.sql'));
  if ((await readFile(marker, 'utf8')) !== 'select 42 as answer')
    throw new Error('Missing the known SQL parent');
  await writeFile(join(models, 'qa_python.py'), example, { flag: 'wx' });
  return null;
}
