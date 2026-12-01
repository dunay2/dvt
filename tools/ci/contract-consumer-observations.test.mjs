import assert from 'node:assert/strict';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { repository } from '../../scripts/lib/feature-mechanization-git-fixture.cjs';
import { observeContractConsumers } from './contract-consumer-observations.mjs';

const contractPath = 'packages/contracts/src/project.ts';
const packageName = '@example/contracts';

function fixture(t) {
  const repo = repository(t);
  const write = (path, value) => {
    mkdirSync(dirname(join(repo.root, path)), { recursive: true });
    repo.write(path, value);
  };
  write(
    'tsconfig.json',
    JSON.stringify({
      compilerOptions: { paths: { [packageName]: ['./packages/contracts/src/index.ts'] } },
    })
  );
  write(contractPath, 'export const schema = 1; export type Result = number;');
  write(
    'packages/contracts/src/index.ts',
    "export { schema as Public, type Result } from './project.js';"
  );
  return {
    ...repo,
    write,
    observe: (revision) =>
      observeContractConsumers({ repoRootPath: repo.root, revision, packageName, contractPath }),
  };
}

test('links public aliases, type imports and direct file imports to the selected Git blob', (t) => {
  const repo = fixture(t);
  repo.write('apps/api/route.ts', "import { Public as parse } from '@example/contracts';");
  repo.write('apps/web/client.tsx', "import type { Result as Model } from '@example/contracts';");
  repo.write('packages/contracts/test/query.ts', "import {schema} from '../src/project.js';");
  repo.write('packages/contracts/src/client.ts', "import type { Result } from './project.js';");
  repo.write('apps/web/unrelated.ts', "/* import {Public} from '@example/contracts' */");
  const before = repo.commit(repo.base);
  repo.write('apps/api/route.ts', "import { schema } from './project.js';");
  const after = repo.commit(before);
  repo.write('apps/web/client.tsx', 'export const dirty = true;');
  assert.deepEqual(repo.observe(before), {
    revision: before,
    exportedSymbols: ['Public', 'Result'],
    consumers: [
      { path: 'apps/api/route.ts', symbols: ['Public'] },
      { path: 'apps/web/client.tsx', symbols: ['Result'] },
      { path: 'packages/contracts/src/client.ts', symbols: ['Result'] },
      { path: 'packages/contracts/test/query.ts', symbols: ['schema'] },
    ],
    uncertainties: [],
  });
  assert.deepEqual(
    repo.observe(after).consumers.map(({ path }) => path),
    ['apps/web/client.tsx', 'packages/contracts/src/client.ts', 'packages/contracts/test/query.ts']
  );
});

test('reports opaque imports and removed producers as reasons to widen', (t) => {
  const repo = fixture(t);
  repo.write(
    'apps/api/opaque.ts',
    "const module = await import('@example/contracts'); use(module);"
  );
  repo.write('apps/api/bridge.ts', "export * as contracts from '@example/contracts';");
  const before = repo.commit(repo.base);
  assert.deepEqual(
    repo.observe(before).uncertainties.map(({ path }) => path),
    ['apps/api/bridge.ts', 'apps/api/opaque.ts']
  );
  rmSync(join(repo.root, contractPath));
  const after = repo.commit(before);
  assert.deepEqual(
    repo.observe(after).uncertainties.map(({ path }) => path),
    [contractPath]
  );
});
