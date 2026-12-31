/** Bound an explicit installation to reviewed bytes and one workspace batch. */
import { DbtProjectPackageApprovalSchema, type DbtProjectPackagesReceipt } from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import { describe, expect, it, vi } from 'vitest';

import type {
  WorkspaceFileBatchMutation,
  WorkspaceStorageScope,
} from '../../../../src/application/ports/workspaceFiles.js';
import { InstallDbtProjectPackages } from '../../../../src/application/services/dbt/InstallDbtProjectPackages.js';

const scope = { tenantId: 'tenant', projectId: 'sales', environmentId: 'dev' };
const command = {
  schemaVersion: 'install-dbt-project-packages-command.v1',
  projectRoot: 'sales',
} as const;
const approval = DbtProjectPackageApprovalSchema.parse({
  name: 'raven_metrics',
  version: '1.0.0',
  sha256: '88ef2ff3ab87f17103effeea788a3218b3893a141a591deb3399fc1b038fb001',
});
const config = "name: raven_metrics\nversion: '1.0.0'\nconfig-version: 2\n";
const macro = '{% macro cents(x) %} ({{ x }} * 100) {% endmacro %}\n';
const lock =
  'packages:\n  - local: vendor/raven_metrics\n    name: raven_metrics\nsha1_hash: 337144fa7b501f4897545bdc4123bba76b680b91\n';
const installed = 'sales/dbt_packages/raven_metrics/';
const vendor = 'sales/vendor/raven_metrics/';
const inputs = {
  'sales/dbt_project.yml': "name: sales\nversion: '1.0.0'\nconfig-version: 2\n",
  'sales/packages.yml': 'packages:\n  - local: vendor/raven_metrics\n',
  'sales/models/orders.sql': 'select 1',
  [vendor + 'dbt_project.yml']: config,
  [vendor + 'macros/cents.sql']: macro,
};
const expected = {
  'sales/package-lock.yml': lock,
  [installed + 'dbt_project.yml']: config,
  [installed + 'macros/cents.sql']: macro,
};

type InstallationTest = Readonly<{
  execute: () => Promise<DbtProjectPackagesReceipt>;
  listFiles: ReturnType<typeof vi.fn>;
  getFileContent: ReturnType<
    typeof vi.fn<(scope: WorkspaceStorageScope, path: string) => Promise<unknown>>
  >;
  apply: ReturnType<typeof vi.fn>;
  resolve: ReturnType<typeof vi.fn>;
}>;
function setup(change: Record<string, string> = {}, approved = [approval]): InstallationTest {
  const content = new Map(Object.entries({ ...inputs, ...change }));
  const listFiles = vi.fn().mockResolvedValue([...content.keys()].sort());
  const getFileContent = vi.fn(async (_scope: WorkspaceStorageScope, path: string) => {
    const text = content.get(path);
    if (text === undefined) throw new Error('Unlisted path ' + path);
    return {
      path,
      name: path,
      language: 'text',
      content: text,
      contentSha256: sha256HexUtf8(text),
      lastModified: '2026-01-01T00:00:00.000Z',
    };
  });
  const apply = vi.fn().mockResolvedValue({ kind: 'applied' });
  const resolve = vi.fn().mockResolvedValue(lock);
  const inspect = vi.fn((files: ReadonlyMap<string, string>) => [
    {
      name: 'raven_metrics',
      version: '1.0.0',
      files: [
        { path: 'macros/cents.sql', content: files.get('vendor/raven_metrics/macros/cents.sql')! },
        { path: 'dbt_project.yml', content: files.get('vendor/raven_metrics/dbt_project.yml')! },
      ],
    },
  ]);
  const useCase = new InstallDbtProjectPackages({
    files: { getFileContent },
    inventory: { listFiles },
    batchMutation: { apply },
    approvals: approved,
    resolver: { inspect, resolve },
  });
  return {
    execute: () => useCase.execute(scope, command),
    listFiles,
    getFileContent,
    apply,
    resolve,
  };
}

function requestedBatch(apply: ReturnType<typeof vi.fn>): WorkspaceFileBatchMutation {
  expect(apply).toHaveBeenCalledOnce();
  expect(apply.mock.calls[0]?.[0]).toEqual(scope);
  return apply.mock.calls[0]?.[1] as WorkspaceFileBatchMutation;
}

describe('InstallDbtProjectPackages', () => {
  it('pins inputs, absent outputs and inventory in the same scope as the installation', async () => {
    const p = setup();
    const receipt = await p.execute();
    expect(p.listFiles).toHaveBeenCalledWith(scope, command.projectRoot);
    expect(p.getFileContent.mock.calls.map(([, path]) => path)).not.toContain(
      'sales/models/orders.sql'
    );
    expect(receipt).toEqual({
      schemaVersion: 'dbt-project-packages-receipt.v1',
      projectRoot: 'sales',
      disposition: 'installed',
      packages: [approval],
      lockSha256: sha256HexUtf8(lock),
    });
    const batch = requestedBatch(p.apply);
    expect(batch.expectedInventory).toEqual({ root: 'sales', paths: Object.keys(inputs).sort() });
    expect(batch.expectedFiles).toContainEqual({
      path: vendor + 'macros/cents.sql',
      expectedContentSha256: sha256HexUtf8(macro),
    });
    for (const path of Object.keys(expected)) expect(batch.expectedFiles).toContainEqual({ path });
    expect(Object.fromEntries(batch.writes.map((file) => [file.path, file.content]))).toEqual(
      expected
    );
    expect(batch.deletes).toEqual([]);
  });

  it('resolves again and checks unchanged content under the mutation lock', async () => {
    const p = setup(expected);
    expect(await p.execute()).toMatchObject({ disposition: 'unchanged', packages: [approval] });
    expect(p.resolve).toHaveBeenCalledWith(expect.anything(), lock);
    const batch = requestedBatch(p.apply);
    expect(batch.writes).toEqual([]);
    expect(batch.expectedFiles).toContainEqual({
      path: 'sales/package-lock.yml',
      expectedContentSha256: sha256HexUtf8(lock),
    });
  });

  it.each(
    [
      [],
      [{ ...approval, name: 'wrong' }],
      [{ ...approval, version: '1.0.1' }],
      [DbtProjectPackageApprovalSchema.parse({ ...approval, sha256: sha256HexUtf8('other') })],
    ].map((approvals) => ({ approvals }))
  )(
    'rejects missing or different operator approval %# before invoking dbt',
    async ({ approvals }) => {
      const p = setup({}, approvals);
      await expect(p.execute()).rejects.toMatchObject({ reason: 'unapproved' });
      expect(p.resolve).not.toHaveBeenCalled();
      expect(p.apply).not.toHaveBeenCalled();
    }
  );

  it('never sends new macro bytes to the process under a previously accepted version', async () => {
    const p = setup({ [vendor + 'macros/cents.sql']: macro + ' ' });
    await expect(p.execute()).rejects.toMatchObject({ reason: 'unapproved' });
    expect(p.resolve).not.toHaveBeenCalled();
    expect(p.apply).not.toHaveBeenCalled();
  });

  it.each([
    installed + 'macros/cents.sql',
    installed + 'macros/extra.sql',
    'sales/dbt_packages/other/dbt_project.yml',
  ])('does not replace or silently retain %s', async (path) => {
    const p = setup({ [path]: 'different' });
    await expect(p.execute()).rejects.toMatchObject({ reason: 'conflict' });
    expect(p.apply).not.toHaveBeenCalled();
  });

  it('rejects concurrent edits even if native resolution completed', async () => {
    const p = setup();
    p.apply.mockResolvedValue({ kind: 'conflict', conflicts: [{ path: 'sales/packages.yml' }] });
    await expect(p.execute()).rejects.toMatchObject({ reason: 'conflict' });
  });

  it.each([
    'sales/.env',
    'sales/profiles.yml',
    'sales/vendor/raven_metrics/macros/credentials.sql',
    'sales/vendor/../secret.sql',
    'sales/dependencies.yaml',
    'sales/DBT_PACKAGES/unknown.sql',
    'sales/packages.yaml',
    'sales/vendor/other/private.key',
  ])('rejects disallowed path %s before reading any inputs', async (path) => {
    const p = setup({ [path]: 'do not disclose' });
    await expect(p.execute()).rejects.toMatchObject({ reason: 'invalid' });
    expect(p.getFileContent).not.toHaveBeenCalled();
    expect(p.resolve).not.toHaveBeenCalled();
    expect(p.apply).not.toHaveBeenCalled();
  });

  it('rejects an inventory outside this project before any read', async () => {
    const p = setup({ 'elsewhere/vendor/raven_metrics/dbt_project.yml': config });
    await expect(p.execute()).rejects.toMatchObject({ reason: 'invalid' });
    expect(p.getFileContent).not.toHaveBeenCalled();
    expect(p.resolve).not.toHaveBeenCalled();
    expect(p.apply).not.toHaveBeenCalled();
  });
});
