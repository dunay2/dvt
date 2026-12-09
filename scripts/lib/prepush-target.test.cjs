/** The local pre-push command must follow its real Git destination. */
const assert = require('node:assert/strict');
const test = require('node:test');
const { main } = require('../verify-prepush.cjs');
const { resolvePrepushTarget } = require('./prepush-target.cjs');

const head = 'a'.repeat(40);
const base = 'b'.repeat(40);
const branch = 'ci/4076';
function fixture({ current = branch, configured = '', bases = [], updates = '' } = {}) {
  return {
    git(args) {
      switch (args[0]) {
        case 'branch':
          return current;
        case 'config':
          return configured;
        case 'rev-parse':
          return args.at(-1).replace('^{commit}', '').replace('HEAD', head);
        default:
          throw new Error('Unexpected Git query');
      }
    },
    pullRequests: () => bases,
    pushUpdates: () => updates,
  };
}
function update(destination, revision = head) {
  return 'refs/heads/' + branch + ' ' + revision + ' refs/heads/' + destination + ' ' + base;
}

test('first push uses the branch preference and an open PR supersedes that preference', () => {
  const argv = ['--hook'];
  const first = fixture({ configured: 'develop', updates: update(branch) });
  assert.equal(resolvePrepushTarget(argv, first), 'develop');
  const promotion = fixture({ configured: 'develop', bases: ['main'], updates: update(branch) });
  assert.equal(resolvePrepushTarget(argv, promotion), 'main');
  assert.throws(() => resolvePrepushTarget(['--base', 'develop'], promotion), /main/);
});

test('manual preflight admits an explicit destination and reports an unknown target', () => {
  assert.equal(resolvePrepushTarget(['--base', 'develop'], fixture()), 'develop');
  assert.equal(resolvePrepushTarget(['--base', 'main'], fixture({ current: 'develop' })), 'main');
  assert.throws(() => resolvePrepushTarget([], fixture()), /gh-merge-base/);
  assert.throws(() => resolvePrepushTarget(['--base'], fixture()), /--base/);
  assert.throws(() => resolvePrepushTarget(['--base', 'feature'], fixture()), /main.*develop/);
});

test('promotions and back-sync use the actual PR base even when its source is a protected branch', () => {
  assert.equal(resolvePrepushTarget([], fixture({ current: 'develop', bases: ['main'] })), 'main');
  assert.equal(
    resolvePrepushTarget([], fixture({ current: 'main', bases: ['develop'] })),
    'develop'
  );
  assert.equal(
    resolvePrepushTarget(
      ['--hook'],
      fixture({ current: 'main', bases: ['develop'], updates: update('main') })
    ),
    'main'
  );
});

test('a protected destination or tag keeps its real policy regardless of branch preferences', () => {
  const main = fixture({ configured: 'develop', updates: update('main') });
  assert.equal(resolvePrepushTarget(['--hook'], main), 'main');
  assert.throws(() => resolvePrepushTarget(['--hook', '--base', 'develop'], main), /main/);
  assert.equal(
    resolvePrepushTarget(['--hook', '--full'], fixture({ updates: update('develop') })),
    'develop'
  );
  const tagged = { ...main, pushUpdates: () => 'refs/tags/v1 ' + head + ' refs/tags/v1 ' + base };
  assert.equal(resolvePrepushTarget(['--hook'], tagged), 'main');
});

test('a push is evaluated against the checked-out commit and every updated destination', () => {
  const wrongHead = fixture({ updates: update('develop', base) });
  assert.throws(() => resolvePrepushTarget(['--hook'], wrongHead), /checkout|checked.out/i);
  const two = fixture({ updates: [update('develop'), update('main')].join('\n') });
  assert.equal(resolvePrepushTarget(['--hook'], two), 'main');
  assert.equal(resolvePrepushTarget(['--hook'], fixture()), undefined);
});

test('the develop preflight only invokes its changed-file validator, and never writes a release receipt', async () => {
  const calls = [];
  const status = await main(['--full'], {
    resolveTarget: () => 'develop',
    runDevelop: (...args) => calls.push(args),
    writePrepushStamp: () => assert.fail('Unexpected release receipt'),
    executePrepushPlan: () => assert.fail('Unexpected release plan'),
  });
  assert.equal(status, 0);
  assert.deepEqual(calls, [['refs/remotes/origin/develop', 'HEAD']]);
});
