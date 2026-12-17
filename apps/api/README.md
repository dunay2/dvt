# dvt-api

`dvt-api` is the authenticated HTTP composition root for DVT.

It owns:

- HTTP route registration
- request parsing and canonical rejection shaping
- auth and tenant-scope checks at the API boundary
- composition of planner, engine, delivery, and adapter dependencies
- operational routes such as health, readiness, version, and admin rebuild

It does not own run lifecycle semantics. Those remain in `@dvt/engine` and the
relevant adapters.

## Architecture and design

Architecture, component placement, command/query rails, relations, evidence,
and document lifecycle are owned by Planning DB. Query that authority before
using repository documents for design work:

```bash
pnpm planning:db:query architecture-designs --limit 100 --no-refresh
pnpm planning:db:query component-profile --component SYS-API-ROOT --no-refresh
pnpm planning:db:query command-query-rails --filter API --no-refresh
pnpm planning:db:query documentation-lifecycle --component SYS-API-ROOT --no-refresh
```

The authored architecture entry is
[`docs/architecture/components/api/index.md`](../../docs/architecture/components/api/index.md).
Generated file, component, test, and traceability views are disposable outputs
assembled only by the explicit `pnpm docs:publish` command.

## Authentication boundary

The authentication and authorization boundary lives across:

- `apps/api/src/domain/auth`
- `apps/api/src/application`
- `apps/api/src/entrypoints/http`
- `apps/api/src/infrastructure/auth`

Tests for that boundary live under `apps/api/test`.

## Local run

```bash
cp .env.example .env
pnpm install
pnpm --filter dvt-api dev
```

- `http://localhost:3000/healthz`
- `http://localhost:3000/readyz`
- `http://localhost:3000/version`

### Optional local data setup

`DVT_LOCAL_DATA_ENABLED=false` is the default. Opt-in requires an absolute,
operator-provisioned, service-owned POSIX mode-0700 `DVT_LOCAL_DATA_ROOT`,
separate from and not nested with `DVT_WORKSPACE_FILES_ROOT`. Enabled Windows
configuration fails closed: POSIX permission checks cannot establish Windows
ACL privacy. Do not enable it there as a way to obtain LOCAL Preview.

Use [`.env.example`](.env.example) to supply explicit positive memory, thread,
spill, open-workspace and concurrent-session budgets before enabling the
option. Memory and spill settings apply per instance, not per session or as
hard RSS limits; retain process/container memory and disk limits.

The protected runtime composes internal capture and exact-generation metadata
ports with the current authorization service, catalog and credential resolver.
Capture is capped at 100000 rows, 16 MiB logical bytes, 1024 rows per pull and
60000 ms. PostgreSQL bigint, boolean and text/varchar (including nullable values)
are admitted. The **Local data** panel exposes explicit capture, refresh and
50-row pages over the selected READY generation when the routes are enabled.
The operator grants `workspace:local-data:view` and, for acquisition,
`workspace:local-data:capture` plus `workspace:source-import:view` in each
authorized environment. Disabled configuration leaves LOCAL routes unavailable.
See the [LIVE and LOCAL contract](../../docs/contracts/data-access-modes.md).

For the built service, pnpm --dir apps/api start:local selects the private-creation
preload before native modules load and sets process umask 0077. This affects ALL
newly created API files and children, including logs and authoring artifacts.
Custom launchers need equivalent private creation policy. Existing files are
never chmodded or repaired. Reconcile shared-artifact requirements and inherited
ACLs before selecting this entrypoint.

The native driver is pinned in `package.json` and the generated lockfile.
Driver upgrades require dependency review and rerunning the actual native
security, persistence/reopen, session-isolation and shutdown tests on a
supported POSIX host; Windows fail-closed tests are not that positive proof.

## Transactional LOCAL generations

Owner: API / Local Data. Governing issues: #3392, #3393 and #3394 under #3388.
Planning DB design GH-3394-COMPOSED-LOCAL-CAPTURE owns this integration; the
accepted metadata contract is docs/contracts/local-data-generation-v1.md.

### Composition and application boundary

The protected runtime binds the current authorizer, warehouse catalog, credential
resolver and its single DuckDbLocalDataRuntime through buildLocalDataCaptureRuntime.
Disabled LOCAL exposes no capability. Configured LOCAL exposes ICaptureLocalDataset
and row-free ILocalDataGenerationReader. Native handles, SQL and paths stay inside
infrastructure. Protected HTTP endpoints expose capture, receipts, the catalog
and exact-generation pages. A rejected column type returns HTTP 422 with
`local_data_unsupported_schema` and the first incompatible column name as the
error target when available. Diagnostics exclude SQL, cell values and provider
errors.

Capture receives an explicit principal, request ID and workspace scope. Its lease
requires current capture and source-view permission before lookup, during bounded
work and immediately before promotion. Metadata reads require current view
permission before storage and before publishing the result. They resolve exact
dataset/generation IDs, without a latest fallback. Authorized cold absence returns
null without creating a workspace database; corruption/errors never become absence.
A structural checkpoint fixture is not a grant. Production consumers are bound by
the trusted composition, not arbitrary callers supplying checkpoint callbacks.

```text
current permission + catalog binding -> one PostgreSQL read-only snapshot
  -> bounded primitive batches -> unpublished DuckDB relation
  -> successful cursor / transaction / client closure
  -> binding + permission recheck -> manifest validation + atomic head CAS
authorized exact-generation query -> validated manifest, no rows/native handles
```

PostgreSQL owns preflight and native session lifetime; the domain owns primitive
batch invariants. DuckDB owns physical types, transactions and publication. The
coordinator owns policy and sequencing. Source closure failure cannot reach
promotion. A failed refresh preserves the prior READY generation.

### Catalog and recovery

initialize creates metadata only when BOTH reserved schemas dvt_meta and dvt_store
are absent. Otherwise both must exist with exactly four expected metadata BASE
TABLEs and matching version/scope. Every transaction verifies the catalog before
interpreting a missing ID. Partial, extra or view-substituted metadata rejects
with CORRUPT_METADATA. There is no automatic reconstruction over retained data.

begin reserves a generation and creates durable unpublished staging. append commits
bounded batches. promote validates manifest and physical relation, seals capture
and compares/swaps the head in one transaction. Reads validate schema and count,
including historical generations. Server-generated hexadecimal relation locators
are checked before interpolation; values/keys use parameters or typed DataChunks.

Deleting both reserved schemas removes internal evidence of initialization.
Inventory checks are not cryptographic integrity or full constraint attestation.
No garbage collection, automatic repair, catalog migration or destructive
compensation exists. A post-COMMIT error can have a persisted outcome; resolve
the capture before retrying instead of claiming rollback.

### Admitted profile and limits

PostgreSQL int4 and int8 map losslessly to BIGINT after checking their signed
ranges. Boolean maps to BOOLEAN and text and varchar map to VARCHAR. Finite
ISO dates in years 0001 through 9999 map to DATE. Fixed numeric(p,s) maps
to DECIMAL(p,s) for 1 <= p <= 38 and 0 <= s <= p. Date and decimal cells
use canonical text for logical byte accounting and transport, with no floating
point conversion. Unbounded numeric, unsupported types and exceptional values
reject the capture before publication. Nullability and ordinal order are preserved.
Only ordinary tables without inheritance are eligible. Views remain LIVE.

The protected composition caps captures at 100000 rows / 16 MiB logical bytes,
1024 rows per pull and 60000 ms. Each batch is capped at 1 MiB / 32 columns.
Logical bytes mean bigint=8, bool=1, null=1 and UTF-8 text bytes. These are not
aggregate disk, source-wire, RSS or CPU quotas; retain instance and host limits.
FIRST N remains sample coverage even when EOF precedes its target. FULL requires
observed EOF; safety or cancellation stops cannot manufacture FULL.

### Security and rollout

Default OFF is preserved. Enabled LOCAL requires POSIX private roots, mode-0700
directories, mode-0600 DB/WAL and explicit private-creation startup described in
apps/api/README.md. Windows opt-in fails closed. The existing runtime owns one
instance per workspace, short sessions, physical checks and draining shutdown.
No addon settings or default grants are widened.

Authorization and DuckDB commit remain separate authorities: the final check is
point-in-time authorization, not cross-store linearizability. Cooperative abort
does not forcibly interrupt arbitrary callbacks. Same-UID/root/mount attackers,
atomic pathname security and continuous spill inspection remain outside the host
boundary. Historical generations and failed staging consume storage; #3398 retains
retention/admission responsibility before sustained use.

Rollback disables LOCAL and drains the runtime. Retain DB/WAL and generation
metadata; no deletion, reconstruction or implicit LIVE fallback. Actual provider
evidence and compatibility/rollout details are recorded in
docs/evidence/ED-20261018-local-capture-integration.md and #3680.

## Deploy notes

`dvt-api` is a monorepo workspace package. Deploy from the repository root so
`workspace:*` dependencies resolve through `pnpm`.

Canonical commands:

```bash
pnpm install --frozen-lockfile --filter dvt-api...
pnpm --filter dvt-api build
pnpm --filter dvt-api start
```

### Railway

1. Push the repo to GitHub.
2. Create a new Railway project from the repository root.
3. Use the repository-root `nixpacks.toml`; Railway/Nixpacks applies it from
   the app root. `apps/api/nixpacks.toml` is kept aligned for explicit
   service-directory configuration. If custom commands are required, use:

- build: `pnpm install --frozen-lockfile --filter dvt-api... && pnpm --filter dvt-api build`
- start: `pnpm --filter dvt-api start`

1. Set environment variables:

- `NODE_ENV=production`
- `LOG_LEVEL=info`
- `SERVICE_NAME=dvt-api`
- `CORS_ORIGIN=*` or the allowed origin list

Railway injects `PORT` automatically.

### Render

1. Push the repo to GitHub.
2. Create a new Web service in Render from the repository root.
3. Set commands:

- build: `pnpm install --frozen-lockfile --filter dvt-api... && pnpm --filter dvt-api build`
- start: `pnpm --filter dvt-api start`

1. Configure environment variables using `.env.example` as the baseline:

- `NODE_ENV=production`
- `LOG_LEVEL=info`
- `SERVICE_NAME=dvt-api`
- `CORS_ORIGIN=*` or the allowed origin list

Render injects `PORT` automatically and commonly uses `HOST=0.0.0.0`.

### Docker

Build from the repository root so the image can resolve workspace packages:

```bash
docker build -f apps/api/Dockerfile -t dvt-api .
docker run --rm -p 3000:3000 --env-file apps/api/.env dvt-api
```

For LOCAL on Docker Desktop with Linux containers, provision a dedicated named
volume with a private service-owned subdirectory. The example uses UID 1000,
the `node` user from the image. Keep the existing authoring volume separate.

```bash
docker volume create raven-local-data
docker run --rm --mount source=raven-local-data,target=/local dvt-api \
  install -d -o 1000 -g 1000 -m 0700 /local/duckdb
docker run --rm --user 1000:1000 --memory 1g -p 127.0.0.1:3000:3000 \
  --env-file apps/api/.env \
  --mount source=raven-local-data,target=/local \
  --mount source=raven-authoring,target=/authoring \
  dvt-api pnpm --dir apps/api start:local
```

Set `DVT_LOCAL_DATA_ROOT=/local/duckdb` and `DVT_WORKSPACE_FILES_ROOT=/authoring`
in the env file together with the LOCAL limits from `.env.example`. The
authoring volume must already be writable by the service user. The database,
Temporal and OIDC addresses must be reachable from the container. Run one
writable API process for this volume and provision a disk quota for it.

### Windows development with a Linux LOCAL API

Keep the normal API for the development stack. To serve only the LOCAL client
from Docker, publish the second API on `127.0.0.1:3102:3000` and set
`VITE_DEV_LOCAL_DATA_DOCKER=true` in the ignored `apps/web/.env.development.local`.
This requires a loopback HTTP development API. Production builds and injected
clients keep their original transport. Never put database credentials in Vite.

Use the same database, issuer, audience, public key endpoint and connection
bindings as the host API. Make the authorized workspace metadata available
read-only at the same relative path under `/authoring`. Keep the private dataset
volume separate. For coordinated restarts, set `DVT_DEV_LOCAL_DATA_CONTAINER` to the name
of a dedicated, provisioned container before running `scripts/run-dev-stack.cjs`.
This option also sets the web flag. Docker must publish only
`127.0.0.1:3102:3000`. Use `http://host.docker.internal:<port>/.well-known/jwks.json`
and `host.docker.internal:<other-port>` for local OIDC and Temporal. Choose two
distinct, available unprivileged ports. The launcher binds those services on
loopback and restarts that container to discard cached session keys. The volume
and permissions stay intact. The operator owns container shutdown. Without the
option, startup uses dynamic ports and does not call Docker for LOCAL.
Grant `workspace:local-data:view` and, for acquisition, `workspace:local-data:capture`
at the intended environment only. The web option grants no permissions.
Verify the catalogue, a sample capture and a read of that exact generation.
An unconfigured server returns 404 for the catalogue and missing access returns 403.

## Health checks

- liveness: `/healthz`
- readiness: `/readyz`

## Notes

- `nixpacks.toml` pins the Railway build and start posture to repo-root
  `pnpm` commands.
- `apps/api/nixpacks.toml` mirrors the root Nixpacks config for platforms that
  are explicitly pointed at the API service directory.
- TypeScript is strict; source and test topology are discovered from Git and
  Planning DB rather than maintained in local component maps.
