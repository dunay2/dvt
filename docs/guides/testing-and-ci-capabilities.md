---
title: Testing and CI Capabilities
status: Active
owner: engineering
last_reviewed: 2026-11-24
---

# Testing and CI Capabilities

This guide lists the test and CI capabilities currently implemented in the repository, with the
canonical command and source file for each one.

The [PR target guide](./pr-preflight-and-ci-triage.md#pull-request-targets)
distinguishes the DB-free checks for daily integration into `develop` from
the release controls for `main` described below.

## Purpose

- Provide a single entry point for engineers who need to know what can be executed locally.
- Map each capability to the workflow or script that enforces it in CI.
- Reduce ambiguity when extending quality gates or adding new workspaces.

Dependabot's npm `testing` group keeps `vitest`, `@vitest/*`, and
`@testing-library/*` proposals together. Each testing pattern must match a
declared dependency. Every tracked manifest's Vitest
declarations and pnpm overrides must match the root runner's pinned version;
first-match grouping, exclusions, and ignores must not split that family or
exclude any semantic update level. The focused
`tools/ci/dependabot-testing-family.test.mjs` contract runs in the existing
executable CI-tool partition. Grouping proposes a joint review; dependency
compatibility, explicit major-version migration, and all required checks still
determine acceptance. The rationale and current-to-target diagram are recorded
in [#3951](https://github.com/dunay2/dvt/issues/3951#issuecomment-6968415355).

See also:

- [`test-architecture.md`](./test-architecture.md) for repository rules on test taxonomy, harnesses, fixtures, and promotion to shared utilities.

## Root Commands

| Capability                       | Command                                | Source                                                                                                                               |
| -------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Full workspace build             | `pnpm build`                           | [`package.json`](../../package.json)                                                                                                 |
| Full recursive test run          | `pnpm test`                            | [`package.json`](../../package.json)                                                                                                 |
| Web full Vitest composition      | `pnpm test:web:ci`                     | [`package.json`](../../package.json), [`apps/web/vitest.suites.ts`](../../apps/web/vitest.suites.ts)                                 |
| Web changed-file test routing    | `pnpm test:web:changed`                | [`package.json`](../../package.json), [`apps/web/vitest.suites.ts`](../../apps/web/vitest.suites.ts)                                 |
| Web E2E test run                 | `pnpm test:web:e2e`                    | [`package.json`](../../package.json)                                                                                                 |
| Full type-check gate             | `pnpm type-check`                      | [`package.json`](../../package.json)                                                                                                 |
| Fast pre-push changed gate       | `pnpm verify:changed`                  | [`package.json`](../../package.json)                                                                                                 |
| Pre-push verification gate       | `pnpm verify:prepush`                  | [`package.json`](../../package.json)                                                                                                 |
| Affected local PR preflight      | `pnpm preflight:affected`              | [`package.json`](../../package.json), [`turbo.json`](../../turbo.json)                                                               |
| Affected CI preflight            | `pnpm preflight:affected:ci`           | [`package.json`](../../package.json), [`turbo.json`](../../turbo.json), [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) |
| Local/manual full CI baseline    | `pnpm ci:full`                         | [`package.json`](../../package.json)                                                                                                 |
| Shared static code checks        | `pnpm ci:code:static`                  | [`package.json`](../../package.json)                                                                                                 |
| Planning DB current-schema tests | `pnpm test:planning:db:current-schema` | [`package.json`](../../package.json), [`scripts/planning-db-schema.test.cjs`](../../scripts/planning-db-schema.test.cjs)             |
| Changed-files auto-fix           | `pnpm fix:changed`                     | [`package.json`](../../package.json)                                                                                                 |
| AI local preflight               | `pnpm ai:preflight`                    | [`scripts/ai-preflight.cjs`](../../scripts/ai-preflight.cjs)                                                                         |
| Changed-files lint/format gate   | `node scripts/check-changed.cjs`       | [`scripts/check-changed.cjs`](../../scripts/check-changed.cjs)                                                                       |
| PR closeout rail                 | `pnpm pr:closeout`                     | [`scripts/pr-closeout.cjs`](../../scripts/pr-closeout.cjs)                                                                           |
| Immediate PR check gate          | `pnpm pr:checks`                       | [`tools/ci/pr-check-triage.mjs`](../../tools/ci/pr-check-triage.mjs)                                                                 |
| CI tool contract suite           | `pnpm test:ci-tools`                   | [`package.json`](../../package.json)                                                                                                 |
| Affected workspace build         | `pnpm ci:affected:build`               | [`package.json`](../../package.json)                                                                                                 |
| Affected workspace lint          | `pnpm ci:affected:lint`                | [`package.json`](../../package.json)                                                                                                 |
| Affected workspace test          | `pnpm ci:affected:test`                | [`package.json`](../../package.json)                                                                                                 |
| Affected workspace type-check    | `pnpm ci:affected:typecheck`           | [`package.json`](../../package.json)                                                                                                 |
| ADR-0000 regression gate         | `pnpm traceability:adr0`               | [`package.json`](../../package.json), [`traceability.config.json`](../../traceability.config.json)                                   |

Warm-build note:

- On an already-built worktree, a local warm recursive rebuild can use
  a shell-scoped one-shot form such as `env DVT_CI=1 pnpm -r build`
  on POSIX or `cmd /c "set DVT_CI=1&& pnpm -r build"` from PowerShell.
  See the guardrail note in the `Notes` section below; this is not the
  fresh-worktree default path.
- Root `pnpm build` is now a Turborepo-backed build graph, and the affected
  workspace commands (`pnpm ci:affected:build`, `pnpm ci:affected:lint`,
  `pnpm ci:affected:typecheck`, `pnpm ci:affected:test`) now route through
  governed Turbo task contracts.
  Full-root `pnpm test`, root `pnpm type-check`, and docs commands still keep
  their existing repo-local orchestration. The `ci:code` baseline uses
  `turbo run test` because CI sets `DVT_CI=1`, so package lifecycle hooks skip
  redundant dependency builds and Turbo must own the upstream build graph.
- The shared GitHub Actions setup now restores `.turbo` in addition to the
  pnpm store, so the existing root Turbo `build` path can reuse prior task
  outputs across CI runs. It does not restore `node_modules`. Turbo v3 writer
  and restore identities include the effective installed Node version and runner
  architecture, plus OS, workflow, job, variant and configuration hashes. Writer
  keys remain unique per run and attempt.
- `CI - Code Quality` and `Test Suite` do not expose `TURBO_TOKEN` or
  `TURBO_TEAM` at workflow scope. Remote Turbo cache credentials are scoped to
  trusted non-PR invocations of the governed Turbo build paths; pull-request
  runs keep package scripts on local task execution plus the restored `.turbo`
  cache.
- The shared GitHub Actions setup defaults to
  `pnpm install --frozen-lockfile --prefer-offline`, so jobs prefer the restored
  pnpm store while keeping lockfile enforcement.
- Turbo task contracts explicitly declare `DVT_CI` for `build`, `lint`,
  `typecheck`, and `test`, so CI-only guard behavior is visible to Turborepo
  hashing and task environment handling.
- `turbo.json` is listed in Turborepo `globalDependencies` as well as the
  shared CI `.turbo` cache key. Changes to the task graph therefore invalidate
  both restore-level and task-hash-level cache state.
- `test` and `typecheck` use `outputs: []` because they do not publish governed
  filesystem artifacts. This does not disable Turborepo task caching; it only
  declares that no output files need to be restored.
- The package-level `typecheck` contract is now explicit for every current
  workspace that exposes `build`, so the Turbo-backed
  `pnpm ci:affected:typecheck` path no longer depends on silent `--if-present`
  skips for the current TypeScript package inventory.

## Browser Producer Discovery

The existing scope detector queries the canonical Web CLI with
`--plan --phase=browser` in an isolated Node process, using its exact
`process.execPath`. The runtime adapter loads repository-local TypeScript and
JSON without installing packages. It projects admitted commands through the
existing Cypress shard selector with the hosted count of six; it does not use
the three-shard local `all` projection. Only existing source inputs admitted by the canonical impact frontier may narrow
browser producers. This includes admitted module styles and preserves their
canonical browser policy. The query retains the canonical complete Git acquisition: no-renames paths plus
staged, working and untracked facts. Scope name-only facts cannot replace it
because rename detection can hide a removed browser consumer. Global styles, configuration, mixed or
unknown inputs retain the complete browser matrix. The six PR Vitest groups build dependencies and call the existing executor once
afterward; they do not acquire a dependency graph through a pre-build plan.
Their own installed selector admits zero or exact commands. They remain conservative because
missing dependency evidence can add consumers after installation. Full, push and
root-sensitive runs retain all original producers without loading the planner.

Unsupported loader/runtime, discovery deadlines or malformed output retain the
complete browser matrix with an explicit diagnostic. Unknown paths still face
canonical admission during execution; discovery cannot convert an error into an
empty successful plan. The new four/five-second discovery bounds do not change
browser or test deadlines, provider infrastructure, authorization or gates.

Three strategies were compared before this change: existing producer cache,
shared build-only restoration, and removal of duplicate dependency builds.
Shared restoration showed no benefit over an existing warm HIT, while
`DVT_CI=1` already avoids redundant test dependency builds. The selected
minimum adds no planner job or installed setup barrier. Integrated Node-only
browser discovery measured 0.498/0.503 seconds for the recorded resize/source
import cases; their thirteen unused browser producers accounted for 422/456
accumulated setup seconds. These are job-seconds and local startup observations,
not hosted wall-time predictions. Fresh hosted wall/queue evidence remains a CI
acceptance obligation. Rationale, diagrams and operational receipts are linked
from [#3951](https://github.com/dunay2/dvt/issues/3951#issuecomment-7139041702)
and [its conservative runtime clarification](https://github.com/dunay2/dvt/issues/3951#issuecomment-7139157104).

## CI Tool Timing Evidence

The changed Web plan runs architecture checks before its behavioral Vitest
suites. It still selects the same exact files and complete suites. The
architecture check for Workbench size takes about one minute as part of the full
architecture suite and can reject a candidate before presentation collection.

Complete local controlled browser evidence retains its three disjoint Cypress
batches. The native runner validates all admitted batches before build, builds
the candidate once, and runs each batch against its owned preview. Each batch
must produce complete result evidence. Preview cleanup is part of acceptance.
The preview and build are shared within the invocation and expire with it.
Hosted shard admission and the separate LIVE runtimes keep their existing proofs.
The existing `RouteChangedWebVitestSuites` and `RunWebCypressNative` rails
govern the two steps. The Planning DB designs for execution partitions, local
controlled browser batches, and preview lifecycle are
`GH-3840-CHANGED-WEB-EXECUTION-PARTITIONS`,
`GH-3747-LOCAL-CONTROLLED-BROWSER-PARTITIONS`, and
`GH-3696-NATIVE-PREVIEW-LIFECYCLE`. The combined local execution scope is
`GH-3747-LOCAL-CONTROLLED-PREVIEW-REUSE`.

```mermaid
flowchart LR
  Admit[Admit changed test obligations] --> Architecture[Run architecture]
  Architecture --> Behavior[Run behavioral suites]
  Behavior --> Validate[Validate all controlled browser batches]
  Validate --> Build[Build and start one preview]
  Build --> Batches[Run admitted controlled batches]
  Batches --> Cleanup[Join processes, close preview and accept evidence]
```

`pnpm test:ci-tools` retains one native Node test process, the same selected
files, isolation and concurrency. Its usual TAP/spec output remains available.
Alongside it, `# ci-tool-timing` JSON comments report observed file-container
durations and a descending ranking when every selected file and the native
global summary have been observed. Paths are relative to the repository;
arbitrary test output, errors and environment values are not copied into metrics.

These measurements answer different questions:

- `durationMs` measures one native file container, including its startup.
- `harnessDurationMs` and `counts` describe that file's test harness when Node
  supplies them. They are `null` when absent, including early syntax failures.
- `nativeDurationMs` is Node's global test duration. Concurrent file durations
  must not be added together to represent elapsed suite time.
- The outer `[ci-tool-tests] result` records `wallDurationMs` around the existing
  spawn, its actual exit code and signal. It includes process and reporter costs.

Missing, duplicate or malformed observations produce an explicit `partial`
record without a complete ranking. Timing evidence never grants acceptance:
the native child exit remains authoritative, and missing completion or a signal
cannot become a successful exit. Compare runs with the same mode, selection,
platform and execution conditions before proposing a performance change.

The catalog owns selection, the dependency reader owns import traversal, the
CLI owns invocation, and the reporter projects native events into the timing
read model. These remain parts of `ValidateCiScopeOptimizationContract` under
the existing CI scope optimization capability; no new product rail is added.

## Architecture Source And Lint Evidence

Architecture dependency fixtures reuse the existing
`CheckArchitectureDependencyBoundaries` report query through
`tools/ci/architecture-dependency-acquisition.mjs`. Its optional explicit
`{configFile, targets}` request loads the complete configuration and a
fixture-absolute TypeScript configuration using dependency-cruiser's public
loaders. Calls without that request retain the production targets and report
options. Each fixture has an owned temporary root and an independent analysis;
the query does not change global working directory, run concurrent analyses or
cache reports.

The existing native test entry composes focused `.cases.mjs` families with
sequential awaited imports so asynchronous module loading retains original case
registration order, its worker and discovered-producer identity. Two real
CLI controls compare valid/forbidden graphs, rules, type-only edges and alias
resolution with the query. Independent roots and repeated source edits prove
fresh analysis; malformed configuration and invalid scope reject. Cleanup
accepts only registered temporary roots. The two independent real API reports
used for deterministic reachability evidence remain intact.

The root cross-package private-import rule captures the source package identity
and excludes that same package using dependency-cruiser's group matching. It
does not enumerate directories relative to the process working directory. CLI
and query therefore use the same rule set, including for new kebab-named fixture
packages. Existing public-entry exceptions, error severity and other rules are
retained; prefix-similar names and value/type-only private imports have semantic
negative controls.

Canvas architecture checks inspect the complete sorted TypeScript inventory,
including nested directories and symbolic-link targets. Directory entries supply
ordinary file metadata; only symbolic links require a separate stat. The draft
boundary check reads each unique source once through the existing bounded
`readArchitectureSources` reader. Its 32-file batches, input ordering and read
failure propagation remain unchanged. Acquisition occurs inside the test budget.

`tools/ci/precommit-hook-wiring.test.mjs` owns the canonical staged/canonical
ESLint configuration checks and the unused-declaration negative fixtures. It
reuses the same staged linter for both concerns. One 30-second test budget covers
cold configuration resolution and all three fixtures: unused variables and type
imports must fail with severity two, while public exports and effectful calls
remain accepted. The existing CI-tool suite and changed-file route execute this
evidence; a separate Web Vitest linter bootstrap is unnecessary.

These changes reduce repeated acquisition without narrowing inspected sources,
adding a cache, prewarming tests, or changing worker isolation or required gates.

## Hosted Vitest Groups

Full Test Suite runs distribute the existing Web primary-suite composition across
five concurrent jobs: `unit` and `architecture` each run their existing delegate;
`presentation-1`, `presentation-2` and `presentation-3` run the same presentation
delegate with Vitest's native `--shard=1/3`, `--shard=2/3` and `--shard=3/3`.
Every partition retains its existing config, per-file isolation, one CI fork and
4 GB old-space limit. No test selection catalog, scheduler or result cache is added.
Local `pnpm test:web:ci` still runs the complete composition. Ordinary Web PRs
place admitted primary commands in their matching groups, Canvas unit commands
in `unit`, and Canvas Presentation commands in the three Presentation groups
using their original focus config and native shards. The residual `changed`
group executes other focus commands and exact-file batches once. The existing
affected-suite router still selects the complete obligation plan; omitting the
execution-group selector preserves complete local execution.

The measured full run at `0f97c2b2` spent 615 seconds executing Presentation
(682 seconds for its hosted job), making that job the Test Suite critical path.
The previous matrix used two Presentation halves and a serial Unit/Architecture
job. Thirds divide Presentation further, while separate Node jobs remove the
serial Unit/Architecture path. Native sharding preserves all 382 current
Presentation files without another selection inventory.

The complete Test Suite target is at most 355 seconds against that run's
710 seconds. This partition change does not establish that target: browser
evidence still took about 572 seconds, and the new matrix has not been timed.
Measure complete wall time and total runner time, because each extra job repeats
setup. Local execution remains unchanged; other focus commands and exact-file
batches remain once in the residual `changed` group.

```mermaid
flowchart LR
  Full[Full Web obligations] --> Unit[Unit]
  Full --> Architecture[Architecture]
  Full --> First[Presentation shard 1 of 3]
  Full --> Second[Presentation shard 2 of 3]
  Full --> Third[Presentation shard 3 of 3]
  Unit --> Required[Test Suite required aggregate]
  Architecture --> Required
  First --> Required
  Second --> Required
  Third --> Required
  Required -->|missing failed cancelled or unexpected skip| Reject[Fail]
```

`tools/ci/test-suite-outcome.test.mjs` evaluates the workflow matrix and requires
all three native shard selectors and each Unit/Architecture delegate exactly once.
Applying the installed native sequencer to the configured test specifications
verifies the complete, disjoint union without rerunning test bodies. Vitest 3.2.4
`list --filesOnly` alone does not apply the shard selector. Every selected
group remains merge-blocking through the existing matrix result and required
aggregate; fail-fast stays disabled so failures do not hide sibling partitions'
evidence. Per-job deadlines and all browser partitions stay unchanged.

## Browser Evidence Partitions

The existing Test Suite workflow partitions both `controlled` and `available`
browser obligations into six jobs each through `selectWebCypressShard`. The policy
preserves catalog order and assigns each selected spec exactly once. Planning and
execution use the same capability and shard selectors. The default local
`phase=all` gate uses the same selector and native runner for the three controlled
partitions. Windows runs at most two isolated Chrome batches at once under
[GH-4579-CONTROLLED-BROWSER-WORKERS](https://github.com/dunay2/dvt/issues/4579).
Each worker validates its literal batch. The parent accepts the ordered set
only after all workers and the owned preview have closed.
Explicit `phase=browser` requests retain their selected or unsharded
behavior. The selected union stays complete; local available and unavailable
obligations are unchanged.

The complete affected plan is validated before partition selection. A nonempty
controlled selection can leave a job unassigned when only one or two specs are
affected. That job reports `browser_required=false` and `provider_required=false`
and starts no browser command. An empty original request, unsupported capability,
invalid selector or missing/unknown/restored-retired consumer still fails closed;
an unassigned partition is not successful browser evidence.

All selected browser evidence remains merge-blocking through the existing Test
Suite aggregate. Native runtimes, assertions, deadlines, provider preparation and
cleanup are unchanged. Parallel jobs repeat setup/build work: compare both the
longest lane and summed runner durations when evaluating the improvement, rather
than interpreting six partitions as a guaranteed sixfold speedup. Report cold
and warm preparation separately: the 50-percent complete-wall-time target is
not established by adding partitions, and extra jobs increase runner consumption.

## Immutable Provisioning Image Cache

Planning DB preparation and the provider-backed browser lane share
`.github/actions/prepare-cached-image`. The catalog in
`tools/ci/container-images.json` pins PostgreSQL 16 and 15 to their respective
Linux/amd64 manifests and config digests. Updating either image is a reviewed
catalog change, not a mutable-tag refresh during a job.

An exact cache hit loads the image archive and verifies its Docker identity and
platform without registry access. A miss pulls the pinned manifest once, verifies
it, then saves the image archive immediately. No prefix fallback, automatic
retry, database data, credentials, containers or volumes are cached. Invalid
identity or an unreadable archive fails preparation. Consumers use the verified
runner-local reference with implicit pulls disabled. Database allocation,
readiness, schema bootstrap, test selection and cleanup keep their existing owners.

Actions cache branch isolation still applies: a PR-produced entry is not a
repository-wide warm cache. Existing default-branch workflows populate entries
that subsequent PRs can reuse. Cold or evicted entries still require registry
availability. If a cache is corrupt, delete that exact Actions cache entry and
rerun; never fall back to an unpinned image or bypass verification.

This cache covers the two step-based provisioning paths, not GitHub service
containers, which start before action steps. Their lifecycle remains unchanged.
The executable cache contract is `node --test tools/ci/prepare-cached-image.test.mjs`;
GitHub Actions cache transport is additionally checked in the actual workflow.

## Native Provider Browser Prerequisites

The six `available` Web browser shards use Ubuntu 24.04, Node 22.23.3 and
Chrome stable 155.0.8059.84. The existing Test Suite workflow verifies the
official Chrome package SHA256 and actual Cypress browser discovery before
running provider-backed evidence. Chrome preparation runs only when the
governed Web plan requires a browser. Other matrix phases retain their existing
runner and Node selection.

GH-3735 changes only the available host choice because pinned-group diagnostic
retirement needs Linux 6.9-or-newer process-group signalling and actual
descriptor-duplication capability. The documented Ubuntu 22.04 image has kernel
6.8. An Ubuntu 24.04 label is not proof: the real bootstrap, owned-group,
descriptor and observation probes must succeed before browser admission. Node,
Chrome, providers, scenarios, assertions, shards and their budgets are unchanged.
The [host admission](https://github.com/dunay2/dvt/issues/3735#issuecomment-6436423335)
does not add OS permissions or claim an OS fix for transport failures.

The earlier host comparison remains historical. In the
[exact-product hosted comparison](https://github.com/dunay2/dvt/actions/runs/39682022844),
Ubuntu 22 passed both selected real flows; Ubuntu 24 failed Source Import after
session admission redirected to Login. Both provider preflights passed. That
single trial also used different image/provisioner versions and regions; it does
not prove OS causation or close the intermittent failure in
[#3604](https://github.com/dunay2/dvt/issues/3604#issuecomment-6327499315).
All existing browser scenarios, assertions, budgets, provider cleanup and seven
mandatory merge checks remain required.

The Chrome pin incorporates the corrected native request-collision handling
investigated in #3604. The [Chrome .39 capture](https://github.com/dunay2/dvt/actions/runs/39771586384)
recorded `DevTools: Duplicate request ID` and a NetworkService restart while
Sink passed. The [same-product Chrome .84 comparison](https://github.com/dunay2/dvt/actions/runs/39776376070)
also passed Sink, with a complete capture and no dumps or restart messages
detected on the same runner image. This supports the browser correction; one
observation does not establish that all intermittent failures are eliminated
or replace the required acceptance checks.

### Diagnostic ownership and capability

`DVT_CYPRESS_NETWORK_DIAGNOSTICS=1` retains its opt-in meaning. Non-Linux never
starts the Linux observer or invokes sudo and cannot supply Linux proof. Linux
uses only already-permitted noninteractive host capability; no sudoers, mount,
global trace, sandbox or browser permission change is performed. Denied or
unproven capability rejects before the native browser operation.

The real `SYS-WEB-CHROMIUM-DIAGNOSTICS` boundary separates capture lifecycle,
owned process observation and safe projection. The existing generic lifetime is
recorded as `SYS-CI-LIVE-PROOF-PROCESS-LIFETIME`. Its exact handle, completion and
shared termination stages remain authoritative. A ROOT fallback classifies
unrefined files; it is not evidence that their functions or responsibilities
have been verified.

The private observer bootstrap precedes every privileged source acquisition.
Controller/leader birth, session, group and descriptor identity must match.
Control duplicates the retained descriptor using `pidfd_getfd` and signals the
kernel-pinned group; numeric PID fallback is not admitted. Actual native probes,
including retirement of an owned privileged group, establish capability.
Readiness is bounded to 20 seconds, normal EOF/drain to 10 seconds, then the
shared five-second TERM/five-second KILL stages. Awaitable signal/liveness ports
consume those budgets rather than resetting them. No new lifecycle poller or
watchdog daemon is introduced.

Retirement must finish before capture finalization. Failure still attempts
finalization and retains primary and cleanup errors. Only confirmed group
absence and process close permit retirement; exact private trace-instance
disposal additionally needs its acquisition receipt. Foreign, stale or unknown
identity rejects without guessed deletion. Forced termination or unknown
cleanup remains incomplete, even if some resources were removed. Neither an
empty OOM query nor PID-only signal correlation proves the transport cause.
No raw argv, environment, process/kernel/journal text or private control receipt
is published.

### Python source authority

Shared source facts use the actual TypeScript parser for JS/TS and a bounded
standard-library Python AST adapter only for `.py`. The source is parsed, never
imported or executed. The adapter uses an explicit `PYTHON` executable when
provided; otherwise it uses `python.exe` on Windows or `python3` on POSIX. It
does not install interpreters or guess aliases. Python source requests require
that capability; absent executables, invalid syntax, timeouts or malformed
protocol fail explicitly rather than producing zero declarations.

The configured parser process budget is five seconds with an 8 MiB response
limit and fixed safe errors. Real qualified definitions, imports, source ranges
and implementation/stub facts feed the existing binding, inventory and feature
guards. JS/TS contracts and the canonical binding identifier restriction remain
unchanged. There is no synthetic TypeScript AST or regular-expression fallback
for Python. Protocol/unit fixtures do not replace real Linux-provider evidence.

## Package Test Runner Groups

`Test Suite` keeps package selection in `computeTestPackageMatrix`; the matrix
emitter only groups that selected set for execution. API retains its own
`test:ci` row. Other selected packages use at most two runner groups, partitioned
by even/odd positions in the complete non-API package catalog before intersecting
with the selection. Narrow or reordered diffs therefore keep the same group
ownership. Each group shares one Turbo build of its dependency graphs, followed
by its existing `test` scripts in separate processes. Web, engine coverage,
PostgreSQL and Temporal retain dedicated lanes.

The API row provisions the digest-pinned PostgreSQL 16 image from the existing
container catalog as a GitHub service. Actions waits for database readiness and
passes the allocated loopback port to the API unit and integration command via
`DVT_PG_URL`. Native integration suites share the provider with at most two
test workers. The other package groups receive no database service or endpoint.

Each shared package row uses pnpm's recursive execution with one package at a
time, topological ordering and `--no-bail`. It executes `pnpm run test` in
each selected package rather than recursive `run test`, which can silently omit
a package without that script. A missing script or failed package rejects the
row after the remaining selected packages finish. Serial package execution
avoids new cross-package races for shared ports or files. Empty selections produce no
row. The existing required aggregate and scope rules are unchanged.

`run-turbo-workspace-task.cjs` accepts repeated `--filter` arguments for the
single union build; its no-filter affected-workspace default is unchanged.
Each runner group has a stable Turbo-cache producer identity. Dependency build
cache hits do not replace the package test execution.

## Operational Preflight Helpers

CI scope workflows consume the semantic outputs of `tools/ci/emit-scope.mjs`.
The unused YAML path-filter generator is retired. The existing PostgreSQL policy
smoke retains real policy validation and its TypeScript-config canary; scope
matching and workflow wiring stay covered by their current contract tests.

| Capability                  | Command                                                                                                                | Source                                             |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Repo hygiene diagnostics    | `powershell -ExecutionPolicy Bypass -File .\scripts\hygiene.ps1 -BaseBranch main`                                      | [`scripts/hygiene.ps1`](../../scripts/hygiene.ps1) |
| Shared PR preflight         | `powershell -ExecutionPolicy Bypass -File .\scripts\hygiene.ps1 -BaseBranch main -Preflight`                           | [`scripts/hygiene.ps1`](../../scripts/hygiene.ps1) |
| Shared PR preflight + slice | `powershell -ExecutionPolicy Bypass -File .\scripts\hygiene.ps1 -BaseBranch main -Preflight -SliceCommand "<command>"` | [`scripts/hygiene.ps1`](../../scripts/hygiene.ps1) |
| PR check summary            | `powershell -ExecutionPolicy Bypass -File .\scripts\hygiene.ps1 -PrCheckSummary`                                       | [`scripts/hygiene.ps1`](../../scripts/hygiene.ps1) |
| First-red CI log extraction | `powershell -ExecutionPolicy Bypass -File .\scripts\hygiene.ps1 -LogFirstTriage`                                       | [`scripts/hygiene.ps1`](../../scripts/hygiene.ps1) |

## Package Validation Commands

The Web suite catalog bounds local execution to four isolated forks and CI
execution to one, with a minimum of one in either context. The same construction
owns every primary and focus suite. The CI worker heap remains 4096 MiB; local
execution retains its inherited heap configuration. This scheduling policy does
not change file selection, assertions, timeouts, retries or dependency preparation.
Do not set global CI flags merely to limit workers: `DVT_CI` also changes package
dependency preparation.

Unit and architecture
primary suites, and their `canvas-unit` and `canvas-architecture` focus suites,
default to Node. Browser-dependent tests explicitly declare
`@vitest-environment jsdom`, including tests of persisted session state and
browser-derived language. The persisted workspace-scope test harness requires
that declaration and has an architecture guard for it. Presentation, mixed
Canvas, and other focus suites retain jsdom. Each test file gets a fresh fork
so completed processes release module and DOM memory while the governed suite
coverage remains unchanged. Do not enable `singleFork`: it disables this
isolation and can exhaust the 4 GB worker limit.

A hosted full-route baseline captured on 2026-09-04 took about 845 seconds:
roughly 35 seconds for setup and dependency build, 320 seconds for 273 unit
files, 379 seconds for 217 presentation files, and 101 seconds for 101
architecture files. Vitest environment creation and module collection dominated
assertion time because the three suites then ran sequentially with one isolated
`jsdom` fork per file. This is a diagnostic baseline rather than an SLA;
optimization must preserve coverage and the 4 GB memory boundary. GitHub issue
[#2900](https://github.com/dunay2/dvt/issues/2900) owns the bounded-batch and
non-DOM partition benchmarks, including the evidence journal and final closeout.
The issue records the local comparison and rejected shared-fork alternative.
The selected environment policy
retains all primary files, assertions, isolated workers and existing commands.

The [local worker comparison](https://github.com/dunay2/dvt/issues/3115#issuecomment-6383136858)
kept the same 16 files and 55 cases, product revision and five-second limits.
One isolated worker passed in 896.73 seconds; four passed in 270.96 seconds,
with a slowest observed case of 3769 milliseconds. The complete earlier run
with 14 observed workers had 24 timeouts and two subsequent assertion failures.
These measurements support the local bound; they do not replace the complete
normal pre-push or establish a general performance guarantee.

| Capability                         | Command                                                                    | Scope                                                | Source                                                                                                 |
| ---------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Web app tests                      | `pnpm test:web` or `pnpm --filter @dvt/web test`                           | `apps/web` primary-suite composition                 | [`apps/web/package.json`](../../apps/web/package.json)                                                 |
| Web app CI partition               | `pnpm test:web:ci` or `pnpm --filter @dvt/web test:ci`                     | `apps/web` primary Vitest suites                     | [`apps/web/vitest.suites.ts`](../../apps/web/vitest.suites.ts)                                         |
| Web app changed-file test routing  | `pnpm test:web:changed` or `pnpm --filter @dvt/web test:changed`           | Routed web Vitest suite for local and ordinary PRs   | [`apps/web/vitest.suites.ts`](../../apps/web/vitest.suites.ts)                                         |
| Web app lint                       | `pnpm --filter @dvt/web lint`                                              | Web `src`, Cypress, local configs, and local scripts | [`apps/web/package.json`](../../apps/web/package.json)                                                 |
| Web app type-check                 | `pnpm --filter @dvt/web typecheck`                                         | Web `src`, Cypress, local configs, and local scripts | [`apps/web/tsconfig.eslint.json`](../../apps/web/tsconfig.eslint.json)                                 |
| Web app unit tests                 | `pnpm --filter @dvt/web test:unit`                                         | `*.test.ts`, excluding architecture                  | [`apps/web/vitest.unit.config.ts`](../../apps/web/vitest.unit.config.ts)                               |
| Web app presentation tests         | `pnpm --filter @dvt/web test:presentation`                                 | `*.test.tsx`, excluding architecture                 | [`apps/web/vitest.presentation.config.ts`](../../apps/web/vitest.presentation.config.ts)               |
| Web app architecture tests         | `pnpm --filter @dvt/web test:architecture`                                 | `*.architecture.test.{ts,tsx}`                       | [`apps/web/vitest.architecture.config.ts`](../../apps/web/vitest.architecture.config.ts)               |
| Web app Canvas focus tests         | `pnpm --filter @dvt/web test:canvas`                                       | Canvas route and `views/canvas/**`                   | [`apps/web/vitest.canvas.config.ts`](../../apps/web/vitest.canvas.config.ts)                           |
| Web app Canvas unit focus tests    | `pnpm --filter @dvt/web test:canvas-unit`                                  | Canvas non-architecture `.ts` tests                  | [`apps/web/vitest.canvas-unit.config.ts`](../../apps/web/vitest.canvas-unit.config.ts)                 |
| Web app Canvas UI focus tests      | `pnpm --filter @dvt/web test:canvas-presentation`                          | Canvas non-architecture `.tsx` tests                 | [`apps/web/vitest.canvas-presentation.config.ts`](../../apps/web/vitest.canvas-presentation.config.ts) |
| Web app Canvas architecture focus  | `pnpm --filter @dvt/web test:canvas-architecture`                          | Canvas architecture tests                            | [`apps/web/vitest.canvas-architecture.config.ts`](../../apps/web/vitest.canvas-architecture.config.ts) |
| Web app Monaco focus tests         | `pnpm --filter @dvt/web test:monaco`                                       | Code/Artifacts/Diff Monaco route surfaces            | [`apps/web/vitest.monaco.config.ts`](../../apps/web/vitest.monaco.config.ts)                           |
| Web app shell/session focus tests  | `pnpm --filter @dvt/web test:shell-session`                                | App shell, session, scope, and composition surfaces  | [`apps/web/vitest.shell-session.config.ts`](../../apps/web/vitest.shell-session.config.ts)             |
| Web app E2E (Cypress)              | `pnpm --filter @dvt/web test:e2e`                                          | `apps/web` browser runtime contract                  | [`apps/web/package.json`](../../apps/web/package.json)                                                 |
| Web app E2E native (Cypress)       | `pnpm --filter @dvt/web test:e2e:native -- --spec <path>`                  | `apps/web` local browser proof                       | [`tools/ci/run-web-cypress-native.mjs`](../../tools/ci/run-web-cypress-native.mjs)                     |
| Engine package tests               | `pnpm test:engine`                                                         | `@dvt/engine`                                        | [`package.json`](../../package.json)                                                                   |
| Contracts package tests            | `pnpm test:contracts`                                                      | `@dvt/contracts`                                     | [`package.json`](../../package.json)                                                                   |
| Contracts compile gate             | `pnpm test:contracts:compile`                                              | `@dvt/contracts`                                     | [`package.json`](../../package.json)                                                                   |
| API package tests                  | `pnpm --filter dvt-api test`                                               | `apps/api`                                           | [`apps/api/package.json`](../../apps/api/package.json)                                                 |
| API package CI tests               | `pnpm --filter dvt-api test:ci`                                            | `apps/api` after CI dependency graph build           | [`apps/api/package.json`](../../apps/api/package.json)                                                 |
| API package lint                   | `pnpm --filter dvt-api lint`                                               | `apps/api` TypeScript sources, tests, and configs    | [`apps/api/package.json`](../../apps/api/package.json)                                                 |
| API protected runtime integration  | `pnpm --filter dvt-api test:integration`                                   | `apps/api` OIDC + PostgreSQL runtime                 | [`apps/api/package.json`](../../apps/api/package.json)                                                 |
| PostgreSQL adapter tests           | `pnpm test:adapter-postgres`                                               | `@dvt/adapter-postgres`                              | [`package.json`](../../package.json)                                                                   |
| Temporal adapter unit tests        | `pnpm test:adapter-temporal`                                               | `@dvt/adapter-temporal`                              | [`package.json`](../../package.json)                                                                   |
| Temporal adapter runtime closure   | `pnpm test:adapter-temporal` then `pnpm test:adapter-temporal:integration` | `@dvt/adapter-temporal`                              | [`package.json`](../../package.json)                                                                   |
| Temporal transformation tests      | `pnpm test:adapter-temporal:integration:transformation`                    | Transformation runtime path                          | [`package.json`](../../package.json)                                                                   |
| Local PostgreSQL lifecycle         | `pnpm postgres:local:up` / `reset` / `down`                                | Development database environment                     | [`scripts/run-local-postgres.cjs`](../../scripts/run-local-postgres.cjs)                               |
| CLI package tests                  | `pnpm test:cli`                                                            | `@dvt/cli`                                           | [`package.json`](../../package.json)                                                                   |
| Delivery package tests             | `pnpm --filter @dvt/delivery test`                                         | `@dvt/delivery`                                      | [`packages/@dvt/delivery/package.json`](../../packages/@dvt/delivery/package.json)                     |
| Outbox worker arch test            | `pnpm --filter dvt-outbox-worker test:arch`                                | `apps/outbox-worker`                                 | [`apps/outbox-worker/package.json`](../../apps/outbox-worker/package.json)                             |
| Temporal time-skipping integration | `pnpm test:adapter-temporal:integration`                                   | Temporal worker/workflow integration                 | [`package.json`](../../package.json)                                                                   |
| Coverage run                       | `pnpm test:coverage`                                                       | Recursive workspace coverage                         | [`package.json`](../../package.json)                                                                   |

API lint retains the root strict ESLint rules and warnings-as-errors policy.
Its type information comes from `apps/api/tsconfig.eslint.json`, covering API
sources, tests and configurations with the canonical compiler options and source
aliases. Imported dependency types remain available without making unrelated
applications or generated outputs project roots. The semantic contract runs in
`pnpm test:ci-tools` and can be checked directly with
`node --test tools/ci/api-eslint-project.test.mjs`. See the
[changed-file lint boundary](../architecture/components/ci-governance/local-changed-files-gate-component.md#changed-file-lint-execution)
for ownership and failure behavior.

## Persisted Semantic Editing Live Proof

Use the existing protected-runtime runner with an isolated PostgreSQL database
named `dvt`, supplied through `DATABASE_URL`. The runner recreates its source
fixtures in `raw` and `public`; never point this proof at an application or
Planning DB database. It owns a separate publication schema and starts real auth,
API, Temporal worker and Web processes. Windows can select native Chrome with
`DVT_SELECTED_CLOSURE_CYPRESS_RUNTIME=native`.

```bash
pnpm --filter @dvt/web test:e2e:selected-closure:live --spec apps/web/cypress/e2e/canvas/canvas-semantic-persistence-run-live.cy.ts
pnpm --filter @dvt/web test:e2e:selected-closure:live --spec apps/web/cypress/e2e/canvas/canvas-semantic-unsupported-live.cy.ts
```

The positive story edits Sort/Fetch over LEFT JOIN, applies and reopens the saved
Substrait, queries selected and model rows, then starts the accepted Preview plan
and verifies its PostgreSQL publication. An unmatched row distinguishes LEFT
from INNER; exact query order and row membership distinguish ordering and limit
errors. Published tables are compared without assuming physical row order.
The selected intermediate Sort must return three rows while the final Fetch
returns two, so ignoring the selected relation cannot pass as model data.

The negative story preserves a canonical but unsupported Sort selector, requires
explicit query rejection, and verifies that no Run was created. Generic Cypress
discovery follows the existing live-only skip convention when no runtime is
configured. Such skips are not proof: closeout requires both explicit live runs
with zero pending or skipped tests. Partial runtime configuration fails.

## Determinism and Replay

Engine coverage runs through `pnpm test:coverage:engine`, which preserves the
package dependency-preparation lifecycle and forwards `--coverage` directly.
The package config consumes the single `engineCoveragePolicy` from root
`vitest.config.ts`: 65% statements/lines/functions and 55% branches, including
unexecuted source. Test Suite requires the fresh `coverage-final.json` artifact;
missing reports fail the job. Executable positive/negative coverage contracts
live in `tools/ci/engine-coverage.test.mjs`. Coverage routing and this evidence
contract are described in the
[Engine Coverage Scope Gate Component](../architecture/components/ci-governance/engine-coverage-scope-gate-component.md).

| Capability                           | Command                 | Source                                                                                                         |
| ------------------------------------ | ----------------------- | -------------------------------------------------------------------------------------------------------------- |
| Determinism lint gate                | `pnpm lint:determinism` | [`package.json`](../../package.json)                                                                           |
| Determinism-focused tests            | `pnpm test:determinism` | [`package.json`](../../package.json)                                                                           |
| Replay-focused tests                 | `pnpm test:replay`      | [`package.json`](../../package.json)                                                                           |
| Temporal integration policy baseline | n/a                     | [`docs/adr/ADR-0001-temporal-integration-test-policy.md`](../adr/ADR-0001-temporal-integration-test-policy.md) |

Current deterministic/runtime coverage includes:

- engine determinism test suites under [`packages/@dvt/engine/test`](../../packages/@dvt/engine/test)
- replay-focused checks under [`packages/@dvt/engine/test`](../../packages/@dvt/engine/test)
- Temporal time-skipping integration tests under [`packages/@dvt/adapter-temporal/test`](../../packages/@dvt/adapter-temporal/test)

## Contracts and Golden Paths

| Capability                           | Command                               | Source                               |
| ------------------------------------ | ------------------------------------- | ------------------------------------ |
| Contract validation                  | `pnpm validate:contracts`             | [`package.json`](../../package.json) |
| Golden-path execution and validation | `pnpm golden:validate`                | [`package.json`](../../package.json) |
| Contract index generation            | `pnpm contracts:index:generate`       | [`package.json`](../../package.json) |
| Contract index drift check           | `pnpm contracts:index:check`          | [`package.json`](../../package.json) |
| RFC 2119 validation                  | `pnpm contracts:rfc2119:validate`     | [`package.json`](../../package.json) |
| Glossary validation                  | `pnpm contracts:glossary:validate`    | [`package.json`](../../package.json) |
| References validation                | `pnpm contracts:references:validate`  | [`package.json`](../../package.json) |
| Idempotency vector validation        | `pnpm contracts:idempotency:validate` | [`package.json`](../../package.json) |
| Executable examples validation       | `pnpm contracts:examples:validate`    | [`package.json`](../../package.json) |

Relevant code and fixtures:

- contracts package: [`packages/@dvt/contracts`](../../packages/@dvt/contracts)
- engine contract tests: [`packages/@dvt/engine/test/contracts`](../../packages/@dvt/engine/test/contracts)
- golden fixtures: [`.golden`](../../.golden)

## Documentation Quality Gates

| Capability                                | Command                                        | Source                                                                                                         |
| ----------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Docs sync                                 | `pnpm docs:sync`                               | [`package.json`](../../package.json)                                                                           |
| Docs sync drift check                     | `pnpm docs:sync:check`                         | [`package.json`](../../package.json)                                                                           |
| Local docs PR fast preflight              | `pnpm docs:pr:fast`                            | [`package.json`](../../package.json)                                                                           |
| Local docs PR full preflight              | `pnpm docs:pr:full`                            | [`package.json`](../../package.json)                                                                           |
| Deterministic docs PR wrapper             | `pnpm docs:pr:create`                          | [`package.json`](../../package.json)                                                                           |
| Docs quality policy check                 | `pnpm docs:quality:check`                      | [`package.json`](../../package.json)                                                                           |
| Docs doctor                               | `pnpm docs:doctor`                             | [`package.json`](../../package.json)                                                                           |
| Changed Markdown lint                     | `pnpm lint:md:changed`                         | [`package.json`](../../package.json)                                                                           |
| Markdown location policy                  | `pnpm docs:gov:locations`                      | [`package.json`](../../package.json)                                                                           |
| Docs governance manifest generate         | `pnpm docs:gov:manifest`                       | [`package.json`](../../package.json)                                                                           |
| Docs governance manifest drift check      | `pnpm docs:gov:manifest:check`                 | [`package.json`](../../package.json)                                                                           |
| Generated-doc single-writer policy        | `pnpm docs:gov:generated-policy`               | [`package.json`](../../package.json)                                                                           |
| Governed changed-files gate               | `pnpm docs:governance:changed-files:check`     | [`scripts/check-governance-changed-files.cjs`](../../scripts/check-governance-changed-files.cjs)               |
| Governance coverage report drift check    | `pnpm docs:governance:coverage-report:check`   | [`scripts/generate-governance-coverage-report.cjs`](../../scripts/generate-governance-coverage-report.cjs)     |
| Governance remediation queue drift check  | `pnpm docs:governance:remediation-queue:check` | [`scripts/generate-governance-remediation-queue.cjs`](../../scripts/generate-governance-remediation-queue.cjs) |
| Changed docs filename policy              | `pnpm docs:gov:filenames:changed`              | [`package.json`](../../package.json)                                                                           |
| Changed docs frontmatter policy           | `pnpm docs:gov:frontmatter:changed`            | [`package.json`](../../package.json)                                                                           |
| Canonical path/link check                 | `pnpm docs:canonical:check`                    | [`package.json`](../../package.json)                                                                           |
| Generated code-state drift check          | `pnpm docs:status:check`                       | [`package.json`](../../package.json)                                                                           |
| Generated capability coverage drift check | `pnpm docs:capability:check`                   | [`package.json`](../../package.json)                                                                           |
| Local docs regenerate-and-validate flow   | `pnpm docs:ci`                                 | [`package.json`](../../package.json)                                                                           |

Published generated documentation routes:

- code-state report: [`planning/status/generated-code-state.md`](../planning/status/generated-code-state.md), assembled on demand from `.generated-docs/`
- knowledge-intake literature: [`planning/status/generated-knowledge-intake-literature.md`](../planning/status/generated-knowledge-intake-literature.md), assembled on demand from Planning DB
- DB surface inventory: [`planning/status/db-surface-inventory.md`](../planning/status/db-surface-inventory.md), assembled on demand from Planning DB
- capability coverage report: [`docs/planning/status/generated-capability-coverage.md`](../planning/status/generated-capability-coverage.md)
- compact docs governance manifest: [`docs/.manifest.json`](../../docs/.manifest.json)
- generated-doc ownership policy: [`docs/generated-docs-policy.json`](../generated-docs-policy.json)
- governance coverage report: [`docs/planning/status/system-governance-coverage-report-20260502.md`](../planning/status/system-governance-coverage-report-20260502.md)
- governance remediation queue: [`docs/planning/status/system-governance-remediation-queue-20260502.md`](../planning/status/system-governance-remediation-queue-20260502.md)

Local docs PR preflight usage:

- `pnpm docs:pr:fast`
- `pnpm docs:pr:full`
- `pnpm docs:pr:full -- --title "docs(docs): Your PR title"`
- `pnpm docs:pr:create -- --title "docs(docs): Subject" --body-file /tmp/dvt-pr-body.md --dry-run`

Command semantics:

- `pnpm docs:ci` is the local-friendly docs validation flow. It regenerates derived docs surfaces first and then validates the resulting worktree.
- `pnpm docs:sync:check` is the strict drift gate for tracked generated docs.
- `pnpm docs:status:check` proves the DB-free local code-state generator;
  `pnpm docs:capability:check` remains the tracked capability drift gate.
- `pnpm docs:publish` is the explicit DB-backed publication operation;
  it queries existing Planning DB authority without importing it, while
  `docs:serve` and `docs:build` validate and consume its untracked output.
- `pnpm docs:gov:manifest` regenerates the tracked compact docs inventory at `docs/.manifest.json`; use `pnpm exec tsx tools/docs/generate-docs-manifest.ts --full --stdout` for the exhaustive audit catalog.
- `pnpm docs:gov:manifest:check` is the strict drift gate for that tracked docs governance manifest.
- `pnpm docs:gov:generated-policy` validates the generated-doc single-writer registry, including source paths, generator commands, tracked versus untracked posture, and required generated markers.
- `pnpm docs:governance:changed-files:check` compares `GIT_BASE...GIT_HEAD`
  against the current file index and accepted fingerprint baseline, falling
  back to a direct tree diff only when shallow PR merge refs cannot provide a
  local merge base. Added and renamed files must be classified, modified files
  must carry an updated accepted fingerprint, deleted files must disappear from
  active indexes, and touched legacy/drift files fail until their governance
  state is resolved.
- `pnpm docs:governance:coverage-report:check` regenerates the governance coverage report from the file/component indexes and fails if totals, drift, legacy, or subdivision reporting is stale.
- `pnpm docs:governance:remediation-queue:check` regenerates the queue that turns coverage gaps into component-scoped remediation tasks and fails when that actionable plan is stale.
- `pnpm docs:gov` now includes the docs manifest generation step, so the aggregate governance command keeps the tracked manifest current during local-friendly docs validation.
- `pnpm docs:gov` also runs the changed-doc filename and ADR/evidence frontmatter gates, so new or changed docs fail locally on canonical naming and doc-class metadata violations without turning historical warning-only docs into global blockers.
- `pnpm verify:changed` composes the applicable changed-file checks and tests.
  `scripts/local-validation-plan.cjs` owns their order; the selector in
  `scripts/lib/changed-test-selection.cjs` owns affected test selection, and
  `scripts/lib/local-test-coverage.cjs` removes only proven overlapping test
  executions. The executor and successful pre-push receipt have separate owners
  in `scripts/lib/local-validation-executor.cjs` and
  `scripts/lib/prepush-validation-stamp.cjs`.
- `pnpm verify:changed --iteration-base=<ref>` provides explicitly partial
  feedback against a verified ancestor. Its frontier includes committed,
  staged, unstaged, deleted and untracked files; it accepts no file filter.
  This mode retains affected static and unit/presentation checks, omits native
  browser and global Planning DB validation, and never writes an acceptance
  receipt. Default verification and final pre-push retain their obligations.
- `pnpm test:verify-prepush` owns the CLI, plan composition, selection,
  coverage, step identity, executor and receipt contracts. Tests live beside
  those owners. Aggregate coverage is identified by the actual command and
  its complete arguments, not by a display name or a shared step identifier.
- Changes to `run-selected-closure-live-proof` or `run-dev-stack` source/tests
  select the matching contract once through this same focused catalog for
  pre-push and PR Quality, retaining test-process Git-environment isolation.
- Workflow/action, root build, CI policy and command-composition changes select
  the complete `pnpm test:ci-tools` contract once, before other selected tests.
  Unknown command ownership also broadens that proof. The selector reports
  which changed inputs caused this decision. Other changes retain their
  focused routes; real adjacent tests are inferred only for known command
  owners, with genuine cross-file dependencies kept explicit.
- Executable CI contract identities come from `EXECUTABLE_CI_TOOL_TESTS` in
  `tools/ci/ci-tool-test-catalog.mjs`. The scope API consumes that catalog directly;
  `workflow-scope.json` names additional invalidating inputs, not another copy
  of the executable test list.
- Governance coverage/remediation report generator edits are routed to their
  exact `node --test scripts/generate-governance-*.test.cjs` suites. That keeps
  AI iteration on report rendering and DB-source normalization under the
  adjacent generator contract instead of escalating to the full planning DB
  suite unless the current schema, DB rails, or shared query-store surfaces changed.
- Planning DB schema edits to the SQL sources declared by
  `tools/planning-db/schema/manifest.cjs`, that manifest, or the fixed
  `scripts/planning-db/current-schema.cjs` reader route through
  `pnpm test:planning:db:current-schema`, which exercises the declarative schema,
  DB-authority boundary, and no-history policy without running the full
  `pnpm test:planning:db` package. When the same slice already changes an adjacent
  current-schema test, the changed-file verifier runs that direct suite once and
  does not add the wrapper command again.
- Command/query rail catalog inspection is DB-first. After governance import,
  `pnpm planning:db:query command-query-rails` reads
  `planning_query_store.command_query_rail_query`; use `--gaps true` for rails
  without implementation refs or explicit missing status, and
  `--duplicates true` for duplicate rail names by type. The import keeps
  manifest symbol refs, source-code refs, governance `cqRails` refs, and
  documentation refs separate; documentation refs help discovery but do not
  satisfy implementation gaps. Before an AI agent creates a new externally
  observable behavior, `pnpm planning:db:query creation-intent --intent "<creation intent>"`
  provides the DB-first preflight for existing rail reuse or
  register-before-creating guidance. Example AI pre-create checks:

  ```bash
  pnpm planning:db:query creation-intent --intent "create a run status query" --limit 5
  pnpm planning:db:query creation-intent --intent "create a governance component command" --type command --limit 5
  ```

  The first output column is the action: `reuse-existing-rail`,
  `complete-existing-rail-before-creating`,
  `resolve-duplicate-before-creating`, or
  `register-new-rail-before-creating`.

- Frontend screen/capability inspection is DB-first. After governance import,
  `pnpm planning:db:query frontend-surfaces` reads the governed frontend
  mechanical truth inventory and distinguishes route existence from product
  closure. Use this before creating or claiming frontend behavior:

  ```bash
  pnpm planning:db:query frontend-surfaces --path /runs --limit 10
  pnpm planning:db:query frontend-surfaces --state preview --limit 20
  pnpm planning:db:query frontend-surfaces --kind route --state operational-product --limit 20
  ```

  The output columns are kind, route path, surface id, screen state, owner,
  plugin count, endpoint count, Zustand store count, TanStack query count, gap
  count, and source document. The screen state vocabulary is
  `operational-product`, `preview`, `disabled-unsupported`, and
  `experimental`.

- Frontend component reflection is DB-first and intentionally separate from
  web runtime validation. After governance import,
  `pnpm planning:db:query frontend-components` reads the component-to-surface
  inventory, while the file and rail views answer narrower questions without
  scanning Markdown or running Vitest:

  ```bash
  pnpm planning:db:query frontend-components --surface web.canvas.graph --limit 20
  pnpm planning:db:query frontend-component-files --component web.component.canvas.CanvasToolbar
  pnpm planning:db:query frontend-component-rails --status gap-needed --limit 20
  ```

  Changes to `scripts/planning-db/frontend-component-inventory.cjs` route to
  `node --test scripts/planning-db-frontend-component-inventory.test.cjs`
  through `pnpm verify:changed`. That keeps component-inventory iterations on
  Node planning DB contracts unless the slice also changes runtime web files,
  shared planning DB infrastructure, or migrations that require the broader DB
  suite.

- Planning/governance DB test-file edits under
  `scripts/planning-db-*.test.cjs`, `scripts/governance-db-*.test.cjs`, and
  the generated planning DB report tests route to the changed `node --test`
  file directly. Shared DB implementation surfaces under `infra/planning-db/`,
  `tools/planning-db/knowledge/`, and `tools/governance-db/` keep the full
  `pnpm test:planning:db` route.
- Changed-file gates use the local changed-file set, not only committed
  `HEAD` diff. That set is the union of the merge-base diff, staged files,
  unstaged tracked files, and untracked non-ignored files. A local pre-push
  pass must therefore not skip just because the active branch has no commit
  ahead of `origin/main`. The component-level API, invariants, transitions,
  consumers, and user stories are documented in
  [Local Changed Files Gate Component](../architecture/components/ci-governance/local-changed-files-gate-component.md).
- `pnpm verify:prepush` routes validation through the current changed-file gates; GitHub Issues owns task status.
- For release promotion, `pnpm verify:prepush` runs changed-file docs,
  markdown, formatting, ARC/QA evidence, fresh feature implementation validation,
  affected tests and applicable ADR-0000 traceability. It admits the complete Web
  browser plan; positively admitted product changes run Vitest plus declared
  host-specific proof locally, with common scenarios retained in required hosted
  acceptance. Native/toolchain/unknown inputs keep full local proof. Explicit
  `test:web:changed` still runs both phases. Root type-check, dependency checks,
  global governance maps and verifier self-tests remain full-mode groups.
- The pre-push hook uses the PR destination. On the release route,
  `DVT_PREPUSH_STRICT=1` requests full verification.
  Only successful outer release pre-push writes a v2 local `.git` validation
  stamp with `purpose: local-push-readiness` for the current `HEAD`, changed-file
  set, and local diff fingerprint; inner `verify:changed` never writes it.
  the hook skips only when that exact state already passed an equivalent or
  stronger gate. If any file content, staged state, untracked file, base ref,
  or `HEAD` changes, the hook runs normally.
  V1 or wrong-purpose receipts reject. A stamp does not attest hosted acceptance.
  The single receipt is replaced only after success: failure on different inputs
  does not erase evidence for the previously validated state. Restoring those
  exact inputs can reuse that receipt; changed inputs cannot.
  The selected-closure native Cypress adapter writes generated screenshots,
  downloads and optional videos under `.dvt/evidence/selected-closure/`, outside
  the source inventory. CI uploads only its `screenshots` subdirectory on failure,
  never the surrounding runtime profiles or credentials. Authored Cypress
  fixtures remain source inputs; no broad browser-source ignore is added.
- `pnpm verify:prepush` is routed through
  [`scripts/verify-prepush.cjs`](../../scripts/verify-prepush.cjs). The router
  gets repository path semantics from
  [`tools/ci/repository-change-scope.mjs`](../../tools/ci/repository-change-scope.mjs)
  instead of owning a parallel path taxonomy. That shared query consumes the
  repository command catalog for `scripts/**`, `tools/ci/**`, `tools/docs/**`,
  `tools/ops/**`, `.github/scripts/**`, and `.github/actions/**`, and it also
  names root CI policy inputs such as `.dependency-cruiser.cjs`. The default router keeps local
  pre-push focused on mechanical changed-file checks. `--full` restores the
  heavier closeout groups:
  - planning DB inventory checks only for planning/query-store surfaces;
  - global governance maps, fingerprints, coverage, and remediation checks only
    for docs/governance/planning/generated surfaces;
  - architecture dependency and affected type-check checks for code, CI policy,
    command tooling, or root TypeScript graph inputs.
- `PR Quality Gate` consumes the same repository validation scope outputs from
  [`tools/ci/scope-config.mjs`](../../tools/ci/scope-config.mjs). On pull
  requests, global governance maps/fingerprints, ADR-0000 traceability,
  feature-mechanization checks, QA artifact validation, and `pnpm arch:deps`
  are routed by the same semantic signals instead of running as a fixed tax on
  unrelated changes. Pushes to `main` and explicit manual full gates keep the
  historical full posture.
- `pnpm verify:prepush -- --full` forces all conditional validation groups while
  retaining the local push-readiness boundary. It does not attest hosted browser
  acceptance. Use explicit `pnpm test:web:changed` for complete local Web execution.
- `pnpm pr:closeout` is the governed final PR rail for committed slices. It can
  run docs/status/governance preparation, caller-supplied targeted checks,
  `pnpm commit`, one final `pnpm verify:prepush -- --full`, and optional `git push` in the
  repository order. Use `--stage-all` when the full local changed set is the
  intended PR scope; without it, the rail requires files to be staged already
  and fails before commit if preparation or checks leave unstaged outputs.
- `pnpm traceability:adr0` is selected in default prepush for ADRs, traceability
  configuration/baseline or governed source inputs through the canonical scope
  signal. A late traceability failure must not publish an inner success receipt.
- `pnpm pr:checks` is a diagnostic summary. It queries the current
  branch PR once, prints a compact failed/pending summary, returns non-zero for
  failed or still-pending GitHub Actions checks, and does not watch or poll.
  Its current empty/all-skipped behavior does not prove acceptance. Before merge,
  read non-draft posture, exact candidate SHA and successful required aggregates
  from GitHub; missing, skipped, cancelled, pending, neutral or old-SHA results do
  not satisfy executed acceptance. Merge only the expected head, after fresh
  base/head DB implementation validation.
  Use `pnpm pr:checks:json` when machine-readable output is needed. Use
  `pnpm pr:checks:first-failure` for an actionable first-failure payload; when
  GitHub Actions never exposes logs for the failed job, the payload reports
  `unstarted_actions_failure` so agents can treat it as external CI
  infrastructure rather than repeating local validation.
- `pnpm ai:preflight` is the AI-facing local preflight. It runs
  `pnpm fix:changed` once, then `pnpm verify:prepush`. Use
  `pnpm ai:preflight -- --full` to preserve the same autofix-first ordering
  before full pre-push validation. This is the preferred local route for agents
  after edits because format-only drift is fixed before the validation stamp is
  written.
- Workspace VS Code settings are tracked under `.vscode/` and make Prettier the
  default formatter on save with `prettier.requireConfig` enabled. They also
  run ESLint code actions on save for TypeScript, TSX, JavaScript, and JSX so
  local editors catch and fix most format/lint drift before a validation gate
  runs. The `test:ai-preflight` contract checks those settings so save-time
  formatting and lint-fix behavior remain part of the repository automation
  posture.
- The repository installs no post-Git automation. A completed Git operation
  leaves the exact committed tree in place; formatting belongs to the positive
  workflow rails contributors actually execute: `lint-staged` in pre-commit,
  the explicit `pnpm fix:changed` / `pnpm ai:preflight` commands, and the
  Prettier check in `pnpm verify:prepush`. Deleted implementation names are not
  retained as executable rejection tests.
- `pnpm verify:prepush -- --full` keeps three outcomes for code diffs:
  - skip when no TypeScript-affecting files changed
  - run `pnpm ci:affected:typecheck` when the diff is workspace-scoped
  - run full `pnpm type-check` when root or cross-workspace TypeScript graph inputs changed
- `pnpm verify:prepush -- --full` also runs `pnpm arch:deps`, the root
  dependency-cruiser gate for repository architecture dependency boundaries.
- `pnpm --filter @dvt/web test:e2e:native` uses the repository-owned native
  Cypress runner in `tools/ci/run-web-cypress-native.mjs`. The runner builds
  the web app in E2E mode, starts and cleans up the Vite preview process tree,
  forwards Cypress arguments after `--`, and removes `ELECTRON_RUN_AS_NODE`
  from the Cypress child process so Electron does not run as Node.
- GitHub workflows keep using explicit strict checks rather than relying on `pnpm docs:ci` as a merge gate.
- `pnpm traceability:adr0` remains a blocking governance gate, with
  [`.github/workflows/pr-quality-gate.yml`](../../.github/workflows/pr-quality-gate.yml)
  as the single remote workflow owner for PR, push, and explicit manual
  governance runs. The command compares current ADR-0000 issues against the
  tracked baseline in
  [`traceability.issue-baseline.json`](../../traceability.issue-baseline.json)
  so CI fails on regressions rather than re-reporting the known historical
  backlog on every run.

Planning-generated pages that are intentionally untracked:

- `docs/planning/index.md`
- `docs/planning/proposals/index.md`
- `docs/planning/reviews/index.md`
- `docs/planning/status/index.md`

## GitHub Workflow Coverage

The object-store fixture used by PR Quality Gate's retained object-file integration
is built from `infra/minio-test/Dockerfile`. It pins the official MinIO source
commit and Go builder digest; the community release no longer supplies a usable
prebuilt image. Each caller runs the returned local image ID, not a mutable tag.
Docker reuses unchanged build layers. Build failure stops the proof; there is no
fallback provider or skipped integration. This image is an isolated test fixture,
not a production deployment. The upstream release and build instructions are
[RELEASE.2025-10-15T17-29-55Z](https://github.com/minio/minio/releases/tag/RELEASE.2025-10-15T17-29-55Z).

### Retired HET browser histories and retained runtime coverage

The HET1/HET2 browser stories and their exclusive wrappers, helpers and Cypress
assets were retired under [#3021](https://github.com/dunay2/dvt/issues/3021).
They required the superseded initial dbt choice, acquisition-node catalog and
Model-local SQL editor. Their historical evidence remains at
[HET1](https://github.com/dunay2/dvt/blob/b00ebb72f742cf28a6c6af187c06b9ca95681b18/apps/web/cypress/e2e/canvas/canvas-het1-object-file-dbt-live.cy.ts)
and [HET2](https://github.com/dunay2/dvt/blob/b00ebb72f742cf28a6c6af187c06b9ca95681b18/apps/web/cypress/e2e/canvas/canvas-het2-rest-artifact-dbt-live.cy.ts).
Those revisions are not executable current-UI acceptance commands.

The retirement preserves these existing proof boundaries:

| Boundary                             | Retained evidence                                                                                                                                                                                                    | Limit                                                                                      |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Object-file load                     | `apps/temporal-worker/test/host/objectFilePostgres.service.integration.test.ts`, its PR Quality Gate job and `infra/minio-test`                                                                                      | Real MinIO, Temporal and PostgreSQL; not the retired Canvas-to-dbt story                   |
| Admission, integrity and atomic load | `packages/@dvt/temporal-object-file-postgres-plugin/test/ObjectFilePostgresPluginRunner.test.ts`, `packages/@dvt/adapter-postgres/test/PostgresObjectFileLoad.test.ts`                                               | Plugin-port negatives and PostgreSQL integration retain their own execution prerequisites  |
| HTTPS policy and immutable artifact  | `apps/temporal-worker/test/runtime/nodeHttpsJsonClient.test.ts`, `packages/@dvt/temporal-http-json-plugin/test/HttpJsonArtifactPlugin.test.ts`, `packages/@dvt/artifacts/test/contentAddressedArtifactStore.test.ts` | Adapter/port tests do not prove a real HTTPS-to-S3-to-PostgreSQL-to-dbt run                |
| Generic public execution lifecycle   | `apps/web/cypress/e2e/canvas/canvas-dvt-join-preview-live.cy.ts`, `apps/web/cypress/e2e/runs/run-controls-live.cy.ts`                                                                                                | Preview, Run, status/events and Cancel/Recover; not HET acquisition recovery to completion |

Contract, planner, plan-verifier, dbt-plugin and Temporal lifecycle tests also
remain unchanged. No current equivalent full HET E2E is claimed. The HET1/HET2
risk records remain open; historical success is not evidence of current browser
coverage, nor does removing the obsolete UI story remove a runtime invariant.

### Workflow owners

- `CI - Code Quality`: ordinary pull requests run affected build/lint/type-check
  preflight through `pnpm preflight:affected:ci`. Pushes to `main` run
  `pnpm ci:docs && pnpm ci:code:static`; Test Suite owns their product tests and
  Engine coverage. The static delegate runs architecture dependencies, types,
  and determinism lint once. Standalone `ci:code` adds `turbo run test` after
  those checks, so determinism lint fails before product test execution.
  Manual runs retain `pnpm ci:full`, including coverage, because dispatching
  Code Quality does not start Test Suite. CI tool contract tests remain separate.
  It does not own ADR-0000 traceability or affected PR package test execution.
  Source: [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)
- `Test Suite`: package tests, affected test routing, dependency graph builds,
  and one complete engine suite with coverage, determinism and replay. On pull
  requests, the heavy dedicated lanes consume one detector job and are skipped
  at job level when their semantic scope is false.
  Source: [`.github/workflows/test.yml`](../../.github/workflows/test.yml)
- `Contracts & Determinism`: schema validation, determinism scan, contract
  compile, golden validation, hash comparison. Draft PRs keep the detector
  closed; `ready_for_review` reopens the detector before merge, and
  `converted_to_draft` re-evaluates the draft guard so in-flight ready-PR runs
  are cancelled and replaced by a skipped draft posture.
  Source: [`.github/workflows/contracts.yml`](../../.github/workflows/contracts.yml)
- `PR Quality Gate`: PR metadata checks, ARC evidence checks, changed-only
  docs governance checks for ordinary pull requests, and Temporal integration.
  Global docs quality, doctor, location, and canonical checks are reserved for
  push/manual full posture. Draft PRs keep the gate closed;
  `ready_for_review` reopens it for merge-gate validation, and
  `converted_to_draft` re-evaluates the draft guard. ARC and ARC-doc
  changed-file checks prefer merge-base diff semantics and fall back to direct
  tree diff only when a shallow PR merge checkout cannot provide a local merge
  base.
  Source: [`.github/workflows/pr-quality-gate.yml`](../../.github/workflows/pr-quality-gate.yml)
- `Dependency Review`: pull-request dependency review with pinned action usage
  and high-severity failure policy. It runs for public repositories and for
  private repositories that set the repository variable
  `GH_ADVANCED_SECURITY_ENABLED=true`; GitHub dependency review otherwise fails
  before evaluating the dependency diff when Dependency graph/GitHub Advanced
  Security is unavailable. Draft PRs stay closed; `ready_for_review` reopens
  the security gate, and `converted_to_draft` closes it again for draft PRs.
  Source: [`.github/workflows/dependency-review.yml`](../../.github/workflows/dependency-review.yml)
- `CodeQL`: JavaScript/TypeScript SAST on pushes to `main`, weekly schedule,
  manual dispatch, and pull requests with security-analysis-relevant changes.
  The PR detector opens the heavy analysis lane for code, dependency manifests,
  workflows, actions, scripts, tools, and root configuration; it keeps docs-only
  and `buzon/**` analysis-only pull requests on the local/docs gates without
  running the full CodeQL job. It runs for public repositories and for private
  repositories that set the repository variable
  `GH_ADVANCED_SECURITY_ENABLED=true`; CodeQL otherwise fails during SARIF
  upload when code scanning/GitHub Advanced Security is unavailable. Draft PRs
  stay closed; `ready_for_review` reopens the SAST gate, and
  `converted_to_draft` closes it again for draft PRs.
  Source: [`.github/workflows/codeql.yml`](../../.github/workflows/codeql.yml)
- `Adapter Postgres Integration Nightly`: scheduled adapter-postgres smoke
  coverage with GitHub issue notification on failure. Its dependency graph
  build uses the same governed Turbo wrapper as PR test lanes.
  Source: [`.github/workflows/adapter-postgres-integration-nightly.yml`](../../.github/workflows/adapter-postgres-integration-nightly.yml)

## Repository Command Catalog

`package.json` is the contributor-facing command registry. CI scope code must
not infer command intent from raw names or broad script paths alone. The
canonical command classifier is
[`tools/ci/repository-command-catalog.mjs`](../../tools/ci/repository-command-catalog.mjs).

The catalog classifies package scripts and script file paths into command
domains such as `runtime-root`, `runtime-package`, `runtime-capability`,
`contracts`, `docs-governance`, `planning-db`, `ci-tooling`, `test-tooling`,
`developer-workflow`, `dev-local`, and `release-ops`.

New package scripts that invoke `scripts/**`, `tools/ci/**`, `tools/docs/**`,
`.github/scripts/**`, or `tools/ops/**` must have a non-`unknown` catalog
classification before they are merged. Unknown classifications fail closed in
tests and are treated as runtime-fanout sensitive by CI scope code.

For root `package.json` changes, CI reads the base and head package blobs on
pull requests. Scripts-only governance and planning DB aliases can keep the
workspace matrix, runtime package tests, adapter-postgres integration,
contracts, determinism, golden, and coverage lanes closed, while
`changed_file_validation_relevant` still keeps changed-file lint/format checks
active. Dependency, lifecycle, unknown, and runtime-capability script changes
remain fail-closed and root-build sensitive.

Root and cataloged workspace manifests share one base/head Git reader and a
path-keyed classification context. Display metadata, including supported
repository/bugs objects and keyword lists, does not widen runtime scope. The
allowed fields and shapes are owned by
[`scope-config.mjs`](../../tools/ci/scope-config.mjs); unknown fields, malformed
values, missing refs, and unreadable blobs retain the existing path-based scope.
Only metadata-only workspace changes are narrowed: workspace scripts and
`lint-staged` do not inherit the root command-alias exemptions. Fixture and
uncataloged manifests cannot use these exemptions either.

Changed-file validation and release checks remain active; accompanying source
or lockfile changes retain their own scope. Current internal dependencies use
`workspace:*`; product code does not consume internal package versions. A new
executable version consumer must be reflected in scope policy before relying on
this exemption. Pushes to `main` and manual full validation remain unchanged.

- `pnpm test:web:changed` is the web changed-file router. It reads changed
  files or explicit `--files` arguments, runs `@dvt/web` dependency
  preparation once, and delegates to the routed Vitest suite command from the
  web suite catalog. Local users and ordinary web pull requests use this route.
  Pushes to `main`, manual workflow runs, and root-build-sensitive pull
  requests distribute the complete composition through the
  [hosted Vitest groups](#hosted-vitest-groups).
- Canvas has narrower local focus lanes for changed-file routing:
  `test:canvas-unit`, `test:canvas-presentation`, and
  `test:canvas-architecture`. The broad `test:canvas` command remains available
  for full Canvas focus validation.
- Shell/session/context changes route to `test:shell-session` before the broad
  unit or presentation lanes.

## Shared CI Scope Logic

The repository centralizes workflow scope detection in:

- [`tools/ci/scope-config.mjs`](../../tools/ci/scope-config.mjs)
- [`tools/ci/emit-scope.mjs`](../../tools/ci/emit-scope.mjs)
- [`tools/ci/ci-scope-outputs.mjs`](../../tools/ci/ci-scope-outputs.mjs)

Each consuming workflow calls `node tools/ci/emit-scope.mjs` once. The adapter
acquires the committed diff and manifest context once, then publishes the four
JSON projections `workflow_scope`, `test_scope`, `contracts_scope`, and
`pr_quality_scope`, together with `workspace_matrix`, `test_matrix`,
`any_changed`, and `any_tests`. Projection flags are JSON booleans: consumers use
`fromJSON` and boolean comparisons; job outputs remain GitHub output strings.
Same-named flags in different projections are not merged: their evidence owners
can have different widening rules. Package-test grouping stays pure in
[`package-test-matrix.mjs`](../../tools/ci/package-test-matrix.mjs).

The matrix-only CLIs and mode argument are retired, without compatibility
aliases. The five workflows still acquire scope independently; shared acquisition
across the whole PR DAG remains owned by #2926/#2928. This cut removes three of
the previous eight invocations, not the remaining five workflow checkouts.
This current CLI contract supersedes the matrix commands and `--mode` examples
in earlier CI implementation proposals; those proposals retain their historical
evidence and are not executable instructions for the current workflows.
PR Quality retains PR-only automatic integrations and existing manual opt-ins;
non-PR full validation and required status names are unchanged.

These files are the canonical source of truth for:

- affected workspace detection
- package test scope detection in [`.github/workflows/test.yml`](../../.github/workflows/test.yml)
- adapter-postgres, contracts, determinism, and coverage scope detection
- Temporal integration scope detection

Code Quality, Test Suite and Contracts scope-diff jobs use shallow checkout and
then the shared [`fetch-scope-base`](../../.github/actions/fetch-scope-base/action.yml)
action to fetch only the base branch ref needed for `origin/<base>...HEAD` or
`origin/<base>` comparisons. This keeps GitHub as the authoritative merge gate
while avoiding full-history checkout before scope detectors and changed-file
gates decide whether heavier lanes apply.

The engine coverage scope is documented as the
[Engine Coverage Scope Gate Component](../architecture/components/ci-governance/engine-coverage-scope-gate-component.md).
For pull requests, `coverage_relevant` is true for the governed engine
workspace scope, including package-level configuration such as
`packages/@dvt/engine/vitest.config.ts`. It also remains true for contracts,
root test configuration, lockfiles, determinism-sensitive commands and every
root-build-sensitive classification, including unknown inputs. Workflow YAML changes stay on the CI
contract and changed-file validation rail instead of opening coverage by
themselves. Unrelated docs-only changes can keep the coverage job closed.

Current workflow consumers:

- [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) uses the shared policy plus
  workspace matrix emission for affected-workspace detection, and now also
  runs `pnpm test:ci-tools` as a merge-gated CI-tool contract lane. Ordinary
  pull requests use `pnpm verify:changed` for changed-file/docs governance
  checks and `pnpm preflight:affected:ci` for affected build, lint, and
  type-check. Package and dedicated tests stay owned by
  [`.github/workflows/test.yml`](../../.github/workflows/test.yml), avoiding a
  second affected Turbo test pass inside Code Quality. Pushes to `main` use
  `pnpm ci:docs && pnpm ci:code:static`, leaving product tests and coverage to
  the mandatory Test Suite lane; manual Code Quality and local full validation
  retain `pnpm ci:full`. The shared package delegate avoids a second static
  command list in the workflow.
  Its shared `any_code` and
  `workspace_global` policy now include `turbo.json`, so Turbo graph changes
  trigger affected-workspace preflight instead of falling through to
  `No affected workspaces`. Workflow YAML changes remain `any_code` and
  changed-file-validation relevant, but do not open affected workspace preflight
  unless they also touch a real root-build input such as the setup action,
  lockfile, Turbo graph, TypeScript config, or runtime orchestration helper.
  `detect-affected`, changed-slice verification, and affected preflight use
  shallow checkout plus `fetch-scope-base` instead of fetching full PR history
  before routing.
- [`.github/workflows/test.yml`](../../.github/workflows/test.yml) uses
  `emit-scope` once in `detect_test_matrix` for PR test routing
  across the web app, workers, and library workspaces. Dedicated web,
  adapter-temporal, adapter-postgres, and engine coverage
  jobs consume that detector's outputs at job level, so irrelevant PRs do not
  spend a runner on checkout, dependency setup, or repeated scope detection.
  Draft PRs keep those heavy lanes closed, and the workflow listens for
  `ready_for_review` so moving a draft PR to ready re-runs the detector and
  restores affected package test coverage. It also listens for
  `converted_to_draft` so ready-to-draft transitions cancel in-flight test
  runs and return the workflow to the skipped draft posture.
  Push/manual and root-build-sensitive PRs select the full package matrix and
  dedicated lanes. Each selected package builds its dependency graph through
  `node scripts/run-turbo-workspace-task.cjs build`. Cacheable
  dependency graph preparation for the dedicated web, adapter-temporal,
  adapter-postgres, and engine coverage lanes also uses the
  same wrapper with the existing package filters; the test, coverage, and
  integration commands remain explicit package commands. The API package matrix command uses
  `pnpm --filter dvt-api test:ci` after this Turbo build step, so CI avoids
  re-entering the local `pretest` dependency build. A PR that changes the PostgreSQL
  projection or Substrait analysis source, the PostgreSQL output schema contract,
  or the Substrait capability catalog, profile or admission rules,
  also exercises the API SQL read-proof suite on PostgreSQL 16. The matrix selects
  the focused `sql-read-proof` row when the full API row is absent. Either row
  participates in the required package-test result. Direct
  `pnpm --filter dvt-api test` keeps its cold-worktree safety net. The shared
  `root_build_sensitive` scope includes root build graph inputs and runtime
  orchestration helpers, so PRs that change the Turbo graph or its
  orchestration helper cannot skip `Test Suite`. Test workflow YAML changes are
  treated as CI policy changes: they stay covered by static/executable CI tool
  contracts and changed-file checks without forcing package tests, web frontend
  tests, coverage, or adapter-postgres integration by
  filename alone. Adapter-postgres integration and engine coverage consume the shared
  `emit-scope` read model instead of local `dorny/paths-filter`
  package-root rules. Engine
  coverage uses the same governed `packages/@dvt/engine/**` package boundary as
  engine package scope, so engine Vitest config changes cannot bypass
  threshold enforcement. Engine is excluded from the generic package matrix:
  coverage runs all its tests once, including determinism and replay; local
  focused commands remain available. `Test Suite Required for Merge` requires
  success for each selected lane and accepts skipped only for justified scope
  or draft posture. Missing scope/results and cancelled/failed jobs reject.
  The web job keeps separate Vitest and browser obligations; each producer retains
  the 25-minute deadline and its own Turbo-cache variant.
  For ordinary web PRs, both execute the same `pnpm test:web:changed` plan with
  their `--phase=vitest` / `--phase=browser` selector and `GIT_BASE` pointing at
  the pull-request base ref. Local default execution still runs both. Browser
  dependencies and disposable PostgreSQL are provisioned only in the browser
  phase when the complete plan requires them. The Web dependency graph builds
  for every Vitest partition and only browser partitions whose planner emits
  `browser_required=true`; an empty or missing browser selection builds nothing.
  The planner still validates the complete obligation before that condition.
  Cancellation or failure of either
  phase rejects the existing required aggregate; fail-fast is disabled so the
  sibling can finish. Pushes to `main`, manual runs and root-sensitive PRs use the
  [hosted Vitest groups](#hosted-vitest-groups) and run
  `pnpm test:web:changed --full --phase=browser` in the browser phase. The router's
  `--full` is not a full-Vitest selector. Local `test:web:ci` expands to
  `@dvt/web` `test:deps` followed by the unit, presentation, and architecture
  Vitest delegates. `pnpm test:web` and `pnpm --filter @dvt/web test` use the
  same primary-suite delegate sequence through the package `pretest` lifecycle,
  so root `turbo run test` and the dedicated web lane mirror the same coverage.
  CI uses the suite catalog's one-worker isolated-fork topology to keep
  hosted-runner memory and process-exit behavior deterministic. The hosted `Web
Frontend Tests` lane and the manual `Full CI` baseline both set the same web
  Vitest old-space value through `NODE_OPTIONS`, so the Vitest parent process
  and forked workers inherit the limit in GitHub Actions. Public web suite
  commands also run `test:deps` before their raw `*:run` delegates so split-suite
  execution preserves the package dependency-build contract. Local `test:deps`
  reuses `scripts/build-workspace-runtime-deps.cjs` with the explicit planner
  test dependency. That helper selects the production closure through pnpm and
  runs its exact package set in one Turbo build, including the consumer when
  `--build-self` is requested. Turbo orders the selected tasks and reuses valid
  outputs; missing or invalidated cache entries compile normally. It does not
  expand the runtime closure to unrelated development dependencies. Temporal
  integration keeps its explicit prepare-then-test sequence under ADR-0001.
  The web architecture suite checks that these package scripts, Vitest config delegates,
  and workflow commands stay aligned with `apps/web/vitest.suites.ts`.
- [`.github/workflows/contracts.yml`](../../.github/workflows/contracts.yml) uses
  `emit-scope` for contract, determinism, and golden routing.
  The workflow no longer owns parallel inline `package.json` filters for those
  lanes. Its detector uses shallow checkout plus `fetch-scope-base`; contract
  hash execution no longer requests full PR history.
- [`.github/workflows/pr-quality-gate.yml`](../../.github/workflows/pr-quality-gate.yml) uses the
  same shared scope surfaces for workflow/global change routing, repository
  validation scope, and Temporal capability lanes. It also runs the
  merge-blocking governance subset from `pnpm verify:prepush` on PRs and
  pushes: changed-doc filename/frontmatter checks when docs changed, governance
  unit coverage, document-unit map, file fingerprints, ADR-0000 traceability,
  repository feature-mechanization manifests and QA
  artifact validation. On PRs those expensive groups are conditional:
  governance maps require `governance_global_relevant`,
  `governance_tooling_changed`, or `root_build_sensitive`; ADR-0000 requires
  `traceability_adr0_relevant`; feature mechanization requires
  `feature_mechanization_relevant`; `pnpm arch:deps` requires
  `code_validation_relevant`; QA artifact validation requires changed docs.
  Workflow YAML edits are CI-policy changes for this scope as well: they keep
  PR metadata, changed-file validation, and CI contract coverage, but no longer
  imply Temporal or adapter-postgres runtime integration by themselves. Pushes
  and manual full gates keep the full remote posture for those checks. The scope
  detector uses depth-two checkout; `emit-scope` acquires the exact PR base SHA
  when missing. Temporal integration jobs keep shallow checkout because they do
  not compute changed-file diffs.

DB-authoritative implementation mechanization runs locally before a merge to
`main`. The exact base/head SHAs, command and result
are recorded on the PR under the approved
[single-team validation boundary](../planning/proposals/mandatory/governance-and-docs/feature-mechanization-db-first-read-model-plan-20260605.md#single-team-validation-boundary).
GitHub does not independently enforce this local control. Repository manifest
validation is DB-free and does not alone trigger CI database preparation; other
DB-backed governance checks retain their existing preparation.

## Independent PR Quality Integrations

[GH-3765's admitted scheduling cut](https://github.com/dunay2/dvt/issues/3765#issuecomment-6779547814)
keeps the existing `EmitWorkflowCapabilityScopes` and
`ValidateTestSuiteEvidenceResult` queries. PR Quality's integration jobs consume
scope flags; they do not consume the completed governance job's artifacts or DB.
Run 42895601852 finished scope at 20:28:29Z but delayed integrations until
20:32:30/31Z behind 244 seconds of unrelated checks.

```mermaid
flowchart LR
  Before[Scope inside PR checks] --> Serial[Completed governance checks]
  Serial --> Delayed[Integration proofs]
  Scope[One fast scope job] --> Checks[PR Quality Checks]
  Scope --> Proofs[Independently selected integrations]
  Scope --> Result[Existing All Checks required aggregate]
  Checks --> Result
  Proofs --> Result
```

The fast job runs the existing policy validation and scope emitter once, without
dependency installation. PR checks and the three integration jobs consume its
outputs directly. There is no second path classifier or compatibility output
step. PR metadata remains checked before dependency installation in PR checks;
invalid metadata still rejects the aggregate even if independent proof work has
already started. Ready PRs retain semantic selection, drafts explicitly justify
skips, pushes retain the current governance posture without opening these three
integrations, and manual runs retain each independent integration opt-in.

PR checks retain a depth-two checkout. Full push/manual governance runs need
complete history in that job because Planning DB bootstrap compares the current
commit with `origin/main` using their actual merge base. A branch-only shallow
checkout omitted that reference and failed the manual bootstrap. Scope detection
and integration checkouts remain shallow; history is not an artifact passed
between jobs, and the comparison base is never replaced with the current commit.

Governance unit coverage also consumes `governance_tooling_changed` and
`root_build_sensitive` from their actual `pr_quality_scope` projection. Reading
those fields from `workflow_scope` previously produced undefined values. The
consumer correction retains the classifier and activates the existing check
when either real flag requires it, even without global governance scope.

`All Checks Required for Merge` directly needs the detector and every producer.
Its actual `github-script` body requires successful detection and PR checks,
valid scope booleans and success from each selected proof. Missing or malformed
scope, failed/cancelled/neutral results, unjustified skips and unsupported events
reject. A failed detector cannot produce acceptance through downstream skips.
Only explicit non-selection or draft posture permits a skipped result.

The PostgreSQL proof prepares its existing worker runtime closure once before
running its two explicit Vitest file filters. This closure includes
adapter-postgres. Direct `pnpm exec vitest` avoids package pretest recursion and
does not forward a standalone `--` before those paths. The previous command
accidentally ran all 47 files and 304 cases, duplicating Test Suite; the intended
AppRole five and TenantRls eight cases remain real database proofs. Test Suite
retains the full suite, and the separate object-file worker vertical remains.
The same MinIO source/Go pins, real services, role provisioning and readiness
checks are retained. Image caching is a separate concern.

`pr-quality-workflow-contract.test.mjs` owns these scheduling, execution and
result contracts. It receives the former PR Quality assertions from the general
workflow parity suite and executes the actual result script with bounded event
and result inputs. Filename filtering uses the installed Vitest parser. The
existing CI test catalog discovers the file and keeps it in its executable
partition; it adds no new test registry or acceptance model.

Measure final hosted wall time, queue, individual steps and runner-minutes.
The observed Test Suite duration of 454 seconds still limits the complete
required pipeline: this change does not prove 50 percent against the green
527-second baseline, whose halfway threshold is 263.5 seconds.

## Runtime Dependency Preparation Rail

`PrepareWorkspaceRuntimeDependencies` names the existing operational command,
not another CLI or a second dependency graph. Its owner is the CI tooling
`WorkspaceRuntimeBuildPolicy`; its application port and adapter are
`scripts/build-workspace-runtime-deps.cjs` (Node CLI invoking pnpm and Turbo).
Inputs are a workspace package, optional included packages, and `--build-self`.
The command returns a successful process exit only after the selected builds
succeed, or an explicit failure. It writes disposable build/cache outputs only.

The scope is the caller's checked-out repository with host execution authority;
it does not access tenant data or grant additional permissions. pnpm owns the
production dependency closure and Turbo owns ordering and content-addressed
reuse. Included closures are additive, including a consumer required transitively
by an explicitly included package. Self-build requires an actual build script.
No package wildcard, implicit global build, persistent database, or test-result
cache is introduced. Independent selected tasks retain the existing concurrency
bound of four.

API's direct `prebuild`, `pretypecheck` and `pretest` hooks reuse this command
after their existing CI/Turbo guard. `predev` uses the same adapter. Integration
preparation requests `--build-self`, so one selected graph prepares dependencies
and API without a second `pnpm build` lifecycle. The actual build, source/test
typecheck and unit/integration test commands retain their existing scope.
The runtime preparation contract owns these caller bindings; the package test
matrix separately owns which tests run. Timing evidence distinguishes actual
work from cache restoration and replayed task logs.

`tools/ci/workspace-runtime-preparation.test.mjs` checks the command boundary:
invalid arguments and package names, absent packages/scripts, malformed discovery,
out-of-repository paths, empty closures, and failed or signalled child processes
must not report successful preparation. Clean-output and cache-restoration
execution evidence is recorded in [#2877](https://github.com/dunay2/dvt/issues/2877).

The selected-closure live-proof runner reuses the dev stack's explicit worker
preparation before starting the API or worker. It skips that preparation only
when the proof explicitly requires an unavailable worker. Preparation failure
aborts startup; a previous local build is not a runtime prerequisite.

## Notes

- Affected workspace commands use the `origin/main` comparison baseline.
- Temporal integration tests require compiled workflow artifacts, per
  [`ADR-0001`](../adr/ADR-0001-temporal-integration-test-policy.md).
- The GitHub workflows remain the authoritative merge gates even when the same command is runnable
  locally.
- For local PR-green work, the canonical operator recipe is
  [PR Preflight And CI Triage](./pr-preflight-and-ci-triage.md).
- `pnpm test:adapter-temporal:integration` is the canonical local wrapper and
  performs the required runtime preparation before invoking the Temporal
  integration suite. CI mirrors that contract through explicit
  `prepare:integration` and `test:integration` steps.
- `pnpm test:adapter-temporal:integration:transformation` is capability-specific
  verification for transformation-flow semantics above the Temporal baseline.
- The Node.js minimum is 22.22.1. `pnpm-workspace.yaml` pins the project runtime
  to 22.23.3 through [`useNodeVersion`](https://pnpm.io/10.x/settings#usenodeversion);
  `.node-version` and `.nvmrc` match it. pnpm downloads this managed runtime on
  first use for `pnpm run` and `pnpm node`, without replacing the system Node.js
  installation. Verify bootstrap with `pnpm node --version` and
  `pnpm node -p process.execPath`; direct scripts use `pnpm node <script> ...`.
  CI keeps its existing Node 22 host selectors, including the available browser
  lane's explicit 22.23.3 pin.
- `pnpm run hooks:precommit` runs Prettier plus
  `tools/ci/eslint-precommit.config.cjs` only for staged files. That projection
  preserves non-type-aware rules and path restrictions, but does not load the
  TypeScript project, TypeScript import resolver, promise rules, unresolved
  import checks, or cycle checks. The canonical `eslint.config.cjs` remains
  unchanged and enforces those semantic rules through changed-file pre-push
  validation and CI.
- The determinism gate runs only when staged files touch
  `packages/@dvt/engine/src/**`, `packages/@dvt/adapter-temporal/src/workflows/**`,
  or the config inputs that govern that gate.
- Several package-level `typecheck` scripts intentionally retain
  `pretypecheck` hooks where their source TypeScript config resolves dependency
  declarations from built workspace outputs. That keeps direct local
  `pnpm --filter <pkg> typecheck` behavior aligned with the package’s existing
  cold-build assumptions instead of creating a fake no-emit contract.
- `pnpm postgres:local:reset` recreates and validates only the local PostgreSQL
  development database. RLS and object-file runtime proofs remain separate CI
  behaviors.
- `pnpm --filter dvt-api test:integration` skips cleanly when `DATABASE_URL` or
  `DVT_PG_URL` is absent; when configured it exercises the real API protected
  runtime with JWKS-backed OIDC verification plus PostgreSQL authorization data.
- The protected-runtime lane keeps one executable entrypoint
  (`apps/api/test/integration/protectedRuntime.integration.test.ts`) while its
  support seams are split under `protectedRuntime.integration.*.ts` for
  bootstrap, auth, persistence, runtime scenarios, workspace-draft scenarios,
  and assertions.
- In the agent sandbox used for this repository, `vitest`/`vite`/`esbuild`
  commands may fail with `spawn EPERM`; when that happens, re-run the same
  validation command with escalated execution before treating it as a real code
  failure.
- A shell-scoped one-shot `DVT_CI` build shortcut is available for
  already-built local worktrees or flows that already ran an explicit
  workspace-graph build: use `env DVT_CI=1 pnpm -r build` on POSIX or
  `cmd /c "set DVT_CI=1&& pnpm -r build"` from PowerShell. It is not the
  canonical fresh-worktree build path, because lifecycle hooks skip their
  dependency-build fallback when `DVT_CI` is set.
- `pnpm build` routes through `turbo run build` in the current repo state.
  Direct package `build` commands still keep their package-local dependency
  fallback when they are not running under `turbo`.
- `pnpm ci:code` routes workspace tests through `turbo run test`. This is the
  canonical fresh CI baseline for package tests because `DVT_CI=1` disables
  package-local pretest build fallbacks. The default `test -> ^build` contract
  creates upstream `dist/**` surfaces before tests import workspace exports.
  `dvt-api#test` additionally requires its own `build`: native recovery tests
  launch a Node child that imports the compiled API modules. The API build owns
  its dependency builds, so a cold test run needs no pre-existing API output.
- `pnpm ci:affected:build`, `pnpm ci:affected:lint`,
  `pnpm ci:affected:typecheck`, and `pnpm ci:affected:test` route through
  `node scripts/run-turbo-workspace-task.cjs` so affected local preflight and
  lightweight CI lanes can reuse the same governed Turbo graph without changing
  the full-root `test` or `type-check` contract.
- `pnpm preflight:affected` is the ordinary PR workspace route. It runs
  affected build, lint, type-check, and test in that order so local and
  explicit operator preflight keeps package test coverage in one command.
- `pnpm preflight:affected:ci` is the Code Quality PR route. It runs affected
  build, lint, and type-check only; `Test Suite` owns package and dedicated
  remote tests for the same pull request. The GitHub job sets `DVT_CI=1` so
  package lifecycle fallbacks do not rebuild dependency graphs after the
  affected Turbo build has already run.
- `CI - Code Quality` uses the root affected preflight commands instead of a
  per-package build/lint/typecheck matrix on pull requests. The CI variant
  avoids duplicating `ci:affected:test` because `Test Suite` already gates
  affected package tests.
- `pnpm arch:deps` is the root architecture dependency guard for package and
  app boundaries. It runs dependency-cruiser plus repository semantic ownership
  checks. It forbids contract-to-runtime imports, planner-to-engine/adapter
  imports, engine-to-adapter imports, adapter-owned canonical/versioned
  contract definitions, adapter contract internals, web-to-backend-adapter
  imports, presentation-to-infrastructure imports, domain-to-framework/runtime
  imports, DVT package cycles, app/runtime-source cross-package deep imports
  outside public API surfaces, and runtime package imports from repository
  scripts/tools.
- `Test Suite` now uses the same Turbo workspace wrapper for non-root PR
  affected dependency builds and dedicated-lane build graph preparation.
  Root-config PRs still use `pnpm build` to exercise the full root graph.
- `Adapter Postgres Integration Nightly` also uses the Turbo workspace wrapper
  for its dependency graph build, so scheduled smoke coverage can reuse the
  same local or remote task-cache path as pull-request test lanes.
- `pnpm governance:refresh` stabilizes Git-derived governance surfaces,
  including local coverage and remediation reports. It does not run
  `planning:db:import`, `governance:db:import`, or DB projection drift checks.
  Planning DB writes are limited to the bounded refresh-run audit; explicit
  bootstrap/recovery imports and publication commands remain separate rails.
- Default `pnpm verify:prepush` delegates changed-slice planning DB inventory
  validation to `pnpm verify:changed` instead of running
  `planning:db:inventory:check` a second time. Full pre-push mode still keeps
  the explicit planning DB inventory step as part of its full closeout
  baseline.
- Dependency review and CodeQL workflows provide the current dependency/SAST
  baseline when the repository has the required GitHub Advanced Security
  capabilities. Private repositories must set
  `GH_ADVANCED_SECURITY_ENABLED=true` after enabling the required GitHub
  security features; without that capability, those workflows are intentionally
  skipped instead of failing before diff analysis. CodeQL uses the repository
  workflow-scope detector on pull requests so a one-file `buzon/**` or
  docs-only PR does not wait for a full SAST run with no analyzable changed
  surface; code, dependency, workflow/action, script/tool, and root-config
  changes remain fail-closed into CodeQL. The manual docs deploy workflow pins
  the Zensical package version used to build the site, and the label-bootstrap
  workflow uses a SHA-pinned `actions/github-script` reference like the other
  active workflows. Remote Turbo cache is configured for trusted non-PR
  workflow steps but requires repository owners to populate `TURBO_TOKEN` and
  `TURBO_TEAM` before it can produce remote cache hits.
- Current branch-protection status checks are repository settings, not tracked
  YAML. Verify in GitHub settings that `CI - Code Quality`, `Test Suite`,
  `PR Quality Gate`, `Contracts & Determinism`, `Dependency Review`, and
  `CodeQL` are required before treating these workflows as a merge guarantee
  for repositories where those GHAS-backed workflows are enabled.
- For slices that change code, config, tests, CI, or docs, include
  `pnpm verify:prepush` in the end-of-task validation baseline before claiming
  the work is ready.
- Process runners share `scripts/prefixed-process-output.cjs` for line-prefixed
  output. It returns the readline handle to the caller, which retains reader
  closure and process lifetime ownership. Chunked, blank and trailing lines keep
  the same formatting; output adaptation does not own process termination.

## Browser Routing Proof Ownership

The browser-routing architecture entry registers bounded contract modules in one
Vitest runtime. The Cypress source graph is acquired once; process and filesystem
doubles are installed by the entry and checked before each case. Splitting these
contracts into independent entries would repeat that acquisition under isolation.

The canonical changed-suite router associates auxiliary TypeScript files under
`src/testing/vitestSuites.browserRouting.*` with the existing
`vitestSuites.browserRouting.architecture.test.ts` entry. Direct test changes keep
their normal exact routing. Adjacent files and mixed product changes retain their
existing validation obligations; this association does not alter browser admission
or introduce another test catalog.

## Controlled Shell Bootstrap Variants

`stubShellBootstrapApis` owns the controlled session and health bootstrap
responses. Configure health variants through its `health` options before
registration; provide `capabilities` explicitly when the scenario owns that
response. Each owned endpoint is registered once. The existing healthy/ready
defaults and absent default capabilities registration remain unchanged.

The controlled fetch registry uses first-match semantics. Registering a second
response for the same method and path does not override the bootstrap default.
Do not change registry priority, infer expected results from the DOM, or copy the
session/probe bootstrap into individual scenarios to work around that boundary.
Fixture tests exercise the actual registry with real HTTP request/response
primitives, including error status, headers, null bodies, reset and fallthrough.

Reload creates a new browser Window. Reinstall the existing controlled fetch
transport through the established `window:before:load` hook; let the application
perform its normal protected admission again. Assert the new session read,
retained route position and absence of unintended graph writes rather than
suppressing startup requests or treating cached state as admission.

Optional-probe expectations follow explicit build inputs. The ordinary client
default enables the probes; a separate build with an explicitly empty
`VITE_PLATFORM_HEALTH_OPTIONAL_PROBES` and an explicit
`PLATFORM_HEALTH_EXPECT_OPTIONAL_DISABLED` Cypress expectation proves the
not-requested posture. Keep the enabled/disabled expectations independent of
observed DOM output and preserve their actual request assertions.
