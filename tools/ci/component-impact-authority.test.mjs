import assert from 'node:assert/strict';
import test from 'node:test';

import { readContractImpactAuthority } from './component-impact-authority.mjs';

const contract = 'packages/contracts/projection.ts';
const paths = ["web/consumer's-file.ts", 'api/consumer.ts'];
const provider = { id: 'Projection', tests: ['contract.test.ts'] };
const edge = { id: 'relation', owner: 'Web', type: 'depends_on', status: 'implemented' };
const binding = { path: paths[0], owner: 'Web', tests: ['web.test.ts'] };

function clientFor(reads) {
  const calls = [];
  return {
    calls,
    async connect() {
      calls.push({ text: 'connect' });
    },
    async query(text, values) {
      calls.push({ text, values });
      if (!values) return { rows: [] };
      const next = reads.shift();
      if (next instanceof Error) throw next;
      assert.ok(Array.isArray(next), 'Unexpected authority read');
      return { rows: next };
    },
    async end() {
      calls.push({ text: 'end' });
    },
  };
}

test('reads providers, directed edges and ownership inside one parameterized read-only snapshot', async () => {
  const client = clientFor([[provider], [edge], [binding]]);
  const result = await readContractImpactAuthority(contract, paths, client);
  const [connect, begin, providers, relations, bindings, commit, end] = client.calls;
  assert.deepEqual(
    [connect.text, begin.text, commit.text, end.text],
    ['connect', 'begin isolation level repeatable read read only', 'commit', 'end']
  );
  assert.deepEqual(
    [providers.values, relations.values, bindings.values],
    [[contract], [[provider.id]], [paths]]
  );
  assert.ok(!bindings.text.includes(paths[0]));
  assert.match(providers.text, /order by c\.component_id/i);
  assert.match(relations.text, /where target_component_id = any\(\$1::text\[\]\)/i);
  assert.match(relations.text, /order by relation_id/i);
  assert.match(bindings.text, /order by path, owner, role, tests/i);
  assert.match(bindings.text, /unnest\(b\.test_paths\) p order by p/i);
  assert.deepEqual(
    { providers: result.providers, relations: result.relations, bindings: result.bindings },
    { providers: [provider], relations: [edge], bindings: [binding] }
  );
});

test('the evidence digest is stable for the same ordered rows and changes with relation status or tests', async () => {
  const read = async (rows, selected = paths) =>
    (await readContractImpactAuthority(contract, selected, clientFor(rows))).digest;
  const digest = await read([[provider], [edge], [binding]]);
  assert.match(digest, /^[0-9a-f]{64}$/u);
  assert.equal(await read([[provider], [edge], [binding]], [...paths].reverse()), digest);
  assert.notEqual(await read([[provider], [{ ...edge, status: 'proposed' }], [binding]]), digest);
  assert.notEqual(await read([[provider], [edge], [{ ...binding, tests: [] }]]), digest);
});

test('closes the dedicated connection and propagates a failed read without committing partial evidence', async () => {
  const failure = new Error('Connection interrupted while reading relations');
  const client = clientFor([[provider], failure]);
  await assert.rejects(
    readContractImpactAuthority(contract, paths, client),
    (error) => error === failure
  );
  assert.equal(client.calls.at(-1).text, 'end');
  assert.ok(!client.calls.some(({ text }) => text === 'commit'));
});
