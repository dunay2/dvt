/** Bind the development stack to an explicitly provisioned loopback LOCAL API. */
const { execFileSync } = require('node:child_process');

// Whitelist metadata in Docker's output. Database and credential bindings stay in the container.
const projection = [
  '{"id":{{json .Id}},"ports":{{json .HostConfig.PortBindings}},',
  '"network":{{json .HostConfig.NetworkMode}},"env":[',
  '{{range .Config.Env}}{{$key := index (split . "=") 0}}',
  '{{if or (eq $key "DVT_LOCAL_DATA_ENABLED") (eq $key "OIDC_JWKS_URI") (eq $key "TEMPORAL_ADDRESS")}}{{json .}},{{end}}{{end}}',
  '""]}',
].join('');

function check(valid, reason) {
  if (!valid) throw new Error('LOCAL API: ' + reason);
}

function checkBinding({ id, network, ports, env }) {
  check(/^[a-f0-9]{64}$/u.test(id), 'expected a container ID');
  check(
    network !== 'host' && env.includes('DVT_LOCAL_DATA_ENABLED=true'),
    'requires an isolated LOCAL container'
  );
  const bindings = ports?.['3000/tcp'] ?? [];
  check(bindings.length === 1 && Object.keys(ports).length === 1, 'expected a single port binding');
  check(
    bindings[0].HostIp === '127.0.0.1' && bindings[0].HostPort === '3102',
    'publish only 127.0.0.1:3102:3000'
  );
}

function servicePort(env, pattern) {
  const match = pattern.exec(env.join('\n'));
  const port = Number(match?.[1]);
  check(
    port >= 1024 && port <= 65535,
    'expected an unprivileged host.docker.internal service port'
  );
  return port;
}

function localDataRuntime({ name, host, localAuth, localTemporal }, run = execFileSync) {
  if (!name) return undefined;
  check(host === '127.0.0.1' && localAuth && localTemporal, 'requires local loopback services');
  check(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/u.test(name), 'invalid container name');
  const options = { encoding: 'utf8', windowsHide: true, timeout: 30000 };
  const info = JSON.parse(
    run('docker', ['inspect', '--type', 'container', '--format', projection, name], options)
  );
  checkBinding(info);
  const authPort = servicePort(
    info.env,
    /^OIDC_JWKS_URI=http:\/\/host\.docker\.internal:(\d+)\/\.well-known\/jwks\.json$/mu
  );
  const temporalPort = servicePort(info.env, /^TEMPORAL_ADDRESS=host\.docker\.internal:(\d+)$/mu);
  check(new Set([authPort, temporalPort, 3102]).size === 3, 'conflicting service ports');
  return {
    authPort,
    temporalPort,
    async restart(waitForHealth) {
      run('docker', ['restart', info.id], options);
      await waitForHealth('http://127.0.0.1:3102/healthz');
    },
  };
}

module.exports = { localDataRuntime };
