/** Verify the optional Linux API lifecycle without changing the developer's Docker installation. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { localDataRuntime } = require('./run-dev-stack.local-data.cjs');
const { startLocalProtectedRuntimeAuth } = require('./run-dev-stack.auth.cjs');

const name = 'raven-local';
const inspect = {
  id: 'a'.repeat(64),
  ports: { '3000/tcp': [{ HostIp: '127.0.0.1', HostPort: '3102' }] },
  network: 'bridge',
  env: [
    'DVT_LOCAL_DATA_ENABLED=true',
    'OIDC_JWKS_URI=http://host.docker.internal:51201/.well-known/jwks.json',
    'TEMPORAL_ADDRESS=host.docker.internal:51202',
  ],
};

function provision(overrides, execute = () => JSON.stringify(inspect)) {
  return localDataRuntime(
    { name, host: '127.0.0.1', localAuth: true, localTemporal: true, ...overrides },
    execute
  );
}

test('without opt-in there is no Docker dependency', () => {
  assert.equal(provision({ name: undefined }, assert.fail), undefined);
});

test('reuse the inspected identity, refresh cached signing keys and await service readiness', async () => {
  const calls = [];
  const runtime = provision({}, (command, args) => {
    calls.push([command, ...args]);
    return JSON.stringify(inspect);
  });
  assert.equal(runtime.authPort, 51201);
  assert.equal(runtime.temporalPort, 51202);
  await runtime.restart(async (url) => calls.push([url]));
  assert.equal(calls[0].at(-1), name);
  assert.deepEqual(calls.slice(1), [
    ['docker', 'restart', inspect.id],
    ['http://127.0.0.1:3102/healthz'],
  ]);
});

test('reject external bootstraps, public bindings, missing or conflicting ports before restart', () => {
  for (const config of [
    { host: '0.0.0.0' },
    { localAuth: false },
    { localTemporal: false },
    { name: '--all' },
  ]) {
    assert.throws(() => provision(config, assert.fail), /LOCAL/);
  }
  for (const change of [
    { network: 'host' },
    { ports: {} },
    { ports: { '3000/tcp': [{ HostIp: '0.0.0.0', HostPort: '3102' }] } },
    { env: [] },
    { env: inspect.env.map((s) => s.replace('51202', '51201')) },
    { env: inspect.env.map((s) => s.replace('host.docker.internal', 'remote')) },
  ])
    assert.throws(() => provision({}, () => JSON.stringify({ ...inspect, ...change })), /LOCAL/);
});

test('the auth service can reuse its assigned loopback port with a new signing key', async () => {
  const first = await startLocalProtectedRuntimeAuth();
  const url = first.oidcEnv.OIDC_JWKS_URI;
  await first.close();
  const second = await startLocalProtectedRuntimeAuth({ port: Number(new URL(url).port) });
  try {
    assert.equal(second.oidcEnv.OIDC_JWKS_URI, url);
    assert.ok((await fetch(url)).ok);
  } finally {
    await second.close();
  }
});
