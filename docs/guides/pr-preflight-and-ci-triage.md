---
title: PR Preflight And CI Triage
status: Active
owner: Product / Architecture / Delivery / Docs
last_reviewed: 2026-12-09
---

# PR Preflight And CI Triage

Operational guide for the path:

`local work -> prepush -> PR -> CI -> green`

Use this guide for implementation slices and PR-green recovery work.

## Governing Baseline

- `AGENTS.md`
- `docs/guides/ai-work-protocol.md`
- `docs/planning/status/governance-document-rule-inventory.md`
- [CI, Prepush & PR Process — Observations and Improvement Log](https://github.com/dunay2/dvt/blob/d3fe40beaa66bd8d98ae9397b76340ff5f895f21/docs/planning/reviews/ci-and-delivery/20260330-ci-prepush-pr-process-observations.md)

## Standard Flow

### Pull request targets

There is one shared `develop` branch for daily integration. Changes reach
`main` through a promotion PR from `develop` or an urgent correction PR from
`hotfix/*` in this repository. The protected integrator checks the source
on the trusted base branch.

```mermaid
flowchart LR
  Feature[Working branch] --> Fast[PR to develop]
  Fast -->|Develop readiness| Develop[develop]
  Develop --> Strict[PR to main with exact base/head DB evidence]
  Strict -->|Seven release checks| Main[main and Release Please]
  Hotfix[hotfix branch from main] -->|PR with source validation| Main
  Main --> Sync[PR back to develop with a merge commit]
  Sync --> Develop
```

#### Integrate into develop

1. Fetch the current base. Before the first push of a working branch, set
   its GitHub PR destination with `git config branch.<branch-name>.gh-merge-base develop`
   (substitute the actual branch name). You can also name the destination for
   a single manual check with `pnpm verify:prepush -- --base develop`. Once
   the PR exists, its actual base takes precedence over the stored preference.
2. Commit through the helper, run `pnpm verify:prepush` and push with the hook
   enabled. Both local entry points use the destination to select checks. Local
   validation requires Git comparison evidence, a checkout matching the committed candidate,
   whitespace checks and the repository formatter and lint rules for affected
   files. If `origin/develop` advanced independently, the local comparison uses
   its unique common ancestor with `HEAD`. Missing or ambiguous ancestry fails
   validation. Hosted validation still requires the exact target revision as an
   ancestor of the proposed merge. A lint warning blocks integration.
   The pre-commit hook caps lint-staged task arguments at 4,096 characters
   to leave room for the Windows command wrapper on large commits.
3. Open the PR with `gh pr create --base develop`, supplying its validated title
   and body. GitHub evaluates the candidate merge in one required job,
   `Develop readiness`. Superseded runs for that PR are cancelled. Resolve
   conflicts or correct failing files, then wait for a successful current
   result on the non-draft PR before merging.

The local and hosted develop checks run without database services, Planning DB
queries, feature-mechanization checks or full test suites. A change to a
PostgreSQL adapter, for example, can integrate here after static checks. Its
actual PostgreSQL behavior must pass the applicable integration tests before
publication.

#### Promote to main

The database-backed `pnpm pr:closeout` helper belongs to release validation.
Run the release validation below for the entire `main` to `develop` diff and
open a PR with base `main`. A retargeted PR must pass the checks for its new
destination. GitHub requires Code Quality, Test Suite, Contracts, CodeQL,
Dependency Review, PR Quality and Release Candidate Integrity. The operator
also records the local Planning DB result for the exact release base and head.
After a squash merge to `main`, synchronize `main` back into `develop` through
a PR using a merge commit. This preserves the published revision as an
ancestor and retains any work integrated since promotion.

#### Apply an urgent correction

Create `hotfix/<issue-or-description>` from the current `main` revision. Open its
PR directly against `main`. GitHub checks the source repository and branch in
the mandatory Release Candidate Integrity workflow. The six other release
checks report a job-level skip on this route. Direct pushes and PRs from forks
or other branch families remain blocked. Synchronize the published correction
back into `develop` with a merge PR.

Release Please can still produce a version proposal. Its generated branch is
outside the publication routes, so version changes follow the ordinary
integration and promotion path from `develop`.

#### Verify the rollout

Land the workflow change by itself before integrating product work. The
bootstrap also needs the trusted workflows for labeling and release-candidate
integrity to carry their `main` destination filter. Promote and synchronize
the CI change, then use a new PR to `develop` to confirm that only
`Develop readiness` runs. Verify a passing candidate and a lint failure, with the local and hosted
develop checks running without database access. Confirm that a promotion still
requires the release checks and local DB evidence. Track the first 20 develop
PRs in [#4076](https://github.com/dunay2/dvt/issues/4076). The proposed target
is a 90th-percentile job duration of three minutes. Report runner queue time
and local pre-push time separately.

### Validate the release candidate

1. Run local diagnostics and branch hygiene:
   - `powershell -ExecutionPolicy Bypass -File .\scripts\hygiene.ps1 -BaseBranch main`
2. Run slice validations (package-level tests/build/typecheck for touched scope).
3. Run repository gate before push:
   - `pnpm verify:prepush -- --base main`
   - This is local push readiness: affected checks and complete browser admission,
     including declared native host proof. Common browser scenarios run in the
     required hosted Test Suite. Native/toolchain/unknown inputs retain full
     local proof. Explicit `test:web:changed` still runs both phases.
4. Push and open/update PR.
   - The pre-push hook re-enters `verify:prepush -- --hook`. When the same
     `HEAD` and local changed-file fingerprint already passed the manual gate,
     the hook skips the duplicate changed-slice run. If the tree changed, it
     runs the gate again.
   - Git aliases and their resolved commit SHAs are equivalent inputs only
     within the same validation mode. Explicit `GIT_HEAD` selects snapshot
     semantics in downstream gates; it is not interchangeable with local
     worktree validation. Moved refs, changed content, or unavailable Git
     evidence must not reuse a successful stamp.
5. If CI is red, use log-first triage:
   - extract failed job logs first
   - patch root cause
   - rerun only required checks

For merge acceptance, read the current PR head and draft state from GitHub and
require successful current-candidate required aggregates. Missing, pending,
failed, cancelled, skipped or neutral required results do not establish executed
acceptance. Confirm the expected head again when merging. `pr:checks` is only a
diagnostic: its current empty/all-skipped behavior is not an acceptance receipt.
The strict repository ruleset and the existing Test Suite fan-in remain enabled;
they retain every selected browser partition and scenario.

After an interruption, repeat `pnpm verify:prepush -- --base main` on the same
clean candidate. The Web phase checks the plan and dependencies again, then
resumes at the first incomplete Vitest command or browser group. The log identifies
each resumed command. Progress is local to this worktree for up to 24 hours. A changed
candidate or execution environment requires new evidence.

For [#4619](https://github.com/dunay2/dvt/issues/4619), the resumable local
pre-push partitions selected `available` specs with the existing Cypress shard
selector into up to six groups. Each group starts a complete LIVE command with
fresh data, services and a disposable database. It records progress only after
the command finishes and cleans up. An interruption repeats that group in full.
The `unavailable` command, direct browser requests and hosted runs retain their
existing execution plans.

The former local plan held one provider for every available spec. A late failure
required repeating the whole capability. The new plan keeps a provider for
only one group and checks the same admitted files.

```mermaid
flowchart LR
  A[Admit the complete plan] --> B[Partition available specs]
  B --> C[Start one fresh provider]
  C --> D[Run the group and retire its resources]
  D -->|Success| E[Record the completed group]
  E -->|More groups| C
  D -->|Failure| F[Stop without advancing]
  E -->|Done| G[Continue the remaining checks]
```

Only outer `verify:prepush` writes receipt v2 with
`purpose: local-push-readiness`, after all selected checks. Inner
`verify:changed` writes no readiness stamp; a later ADR-0000 failure must leave
no partial-success receipt. Receipts bind the effective host platform; Linux
readiness cannot replace required Windows proof in a shared checkout.
Existing fingerprint and validation-level rules
remain unchanged. Historical v1 or wrong-purpose receipts cannot be reused.

Before merging into `main`, run `pnpm docs:feature-mechanization:implementation` against the
existing local Planning DB with explicit `GIT_BASE` and `GIT_HEAD` commit SHAs
and a clean worktree. Record both SHAs, the command and result on the PR. Repeat
when either SHA changes; a cached pre-push stamp is not fresh DB evidence.
Unavailable DB or invalid comparison evidence blocks integration. This
[single-team boundary](../planning/proposals/mandatory/governance-and-docs/feature-mechanization-db-first-read-model-plan-20260605.md#single-team-validation-boundary)
is a local operator obligation, not a check independently enforced by GitHub.

#### Promote an approved release in stages

Record the authorized historical checkpoint and frozen continuation SHA on
the release issue. The checkpoint must be in the continuation's history and
the continuation must be in the shared develop history. Use the exact full
SHAs in `DVT_RELEASE_CHECKPOINT` and `DVT_RELEASE_CONTINUATION` for pre-push
and for the local implementation evidence command. The implementation check
requires a clean checkout and the observed `origin/main` as base.

The continuation must pass the complete implementation proof against the
same Planning DB snapshot. The stage must pass its own changed-file proof.
Published responsibilities remain mandatory. A responsibility whose symbol
is absent from both the base and the stage can belong to the continuation.
The stage validates the owner and tests for each responsibility it delivers.
Historical authority documents must match their exact reviewed Git blobs.
The receipt identifies both extra commits. Run the final promotion with
ordinary validation once the full continuation is restored.

Changes confined to the Test Suite workflow or shared native-browser preparation
action use the [hosted adapter validation boundary](../architecture/components/ci-governance/local-changed-files-gate-component.md#hosted-adapter-validation).
The ordinary local gate retains complete CI contracts and relevant Vitest guards;
the mandatory hosted matrix proves the adapter on its actual platform. Shared,
root-policy or unclassified companions retain the complete local Web command.
This automatic selection does not change the diff, receipt identity or acceptance
requirement. Do not treat a local pass as hosted acceptance or use iteration mode
as a substitute for the gate.

## Conflict Triage And Cleanup Safety

Classify each conflicted file by its current owner and intended change before
choosing either side or resolving it manually. Do not apply a bulk side selection
without checking what it discards. After resolution, scan for conflict markers,
run the affected tests, and follow the commit and validation sequence in
`AGENTS.md` before push.

Branch diagnostics do not authorize deletion. Destructive cleanup remains an
explicit opt-in operation with the confirmation supported by `scripts/hygiene.ps1`;
never infer permission from a branch being reported as superseded.

## First-Red Triage Rule

Do not start by polling loops.

Start with failed-job extraction first, then decide the minimal rerun set.

## Bounded Local Validation Lifetime

The existing `RunChangedSliceVerification` command owns local plan execution;
`verify:prepush` and `ai:preflight` await that same executor. The existing
`RunWebCypressNative` and disposable PostgreSQL proof owners retain resource
cleanup. This change does not select fewer checks or change acceptance evidence.

The validation modules have separate responsibilities. The previous shared plan
module combined selection, composition and execution, while `verify:changed`
imported the pre-push CLI to access its receipt implementation. That dependency
made changes to process containment and receipt identity look like changes to
test routing.

```mermaid
flowchart LR
  CLI[Validation CLI] --> Plan[local-validation-plan: ordered obligations]
  Plan --> Selection[changed-test-selection: affected tests]
  Plan --> Coverage[local-test-coverage: complete deduplicated coverage]
  Selection --> Membership[local-test-membership: literal parent membership]
  Coverage --> Membership
  CLI --> Executor[local-validation-executor: await execution and cleanup]
  Executor --> Process[live-proof-process: owned OS process lifetime]
  CLI -->|only after successful validation| Stamp[prepush-validation-stamp: exact input identity and persistence]
```

`scripts/lib/local-validation-executor.cjs` receives an already constructed plan
and owns execution budgets, environment isolation, interruption and step results.
It does not select checks or write receipts. `scripts/lib/prepush-validation-stamp.cjs`
owns Git input fingerprints, validation-level matching and receipt persistence;
it does not launch validation. Only outer prepush authorizes persistence after
the entire local plan succeeds. Shared command values and labels belong to
`scripts/lib/local-validation-plan-values.cjs`, not to an executable CLI.
The existing plan and CLI modules do not re-export moved implementations.

`scripts/lib/local-test-membership.cjs` owns the private, finite parent-suite
catalog and bounded AST acquisition. Selection imports its parent queries
directly; coverage uses `isParentSuite` without exporting or copying the catalog.
Only unconditional literal test requires prove parent membership. Missing,
duplicate, conditional or nonliteral declarations fail closed. Helper membership
requires a real import by that parent or one of its members.

`local-test-coverage.cjs` retains complete package-invocation validation, effective
coverage and execution deduplication. A parent covers its actual children even
when selected later in the plan; uncovered tests remain selected. The Chromium
diagnostics entry remains the single public test port and loads its cohesive
families in their original order. The existing `test:verify-prepush` includes the
membership contract once. This separation changes neither runtime diagnostics
nor validation flags, receipts or acceptance requirements.

Receipt v2 preserves exact Git fingerprints and validation-level matching. Tests
move with their behavior instead of being copied: executor tests exercise process
lifetimes, receipt tests exercise identity and persistence, and CLI tests retain
the awaited-success-before-stamp boundary. The existing `test:verify-prepush`
command continues to cover the separated validation contracts.

The previous execution boundary was synchronous and unbounded:

```mermaid
flowchart LR
  Plan[Existing validation plan] --> Child[Blocking child command]
  Child -->|eventual success| Stamp[Success stamp]
  Child -->|never exits| Held[Validation remains held]
```

The executor now awaits owned asynchronous processes. Its default per-step and
total execution limits are both 180 minutes. The complete retained Windows plan
in #3951 required approximately 140 minutes across disjoint observed phases,
including all six Web Vitest phases and all 98 browser specifications; the
initial 120-minute limit could not contain that admitted scope. The existing
pre-push step itself invokes the complete nested changed-slice plan, so a short
leaf-test limit would incorrectly terminate a valid compound step. These are
containment limits, not performance targets or individual test deadlines.
The [recorded decision](https://github.com/dunay2/dvt/issues/3951#issuecomment-7116329009)
retains every selected check and the original test, retry, coverage and worker
policies. Nested commands inherit the earlier absolute deadline; starting
another wrapper cannot renew the budget. Output silence is not used as a
timeout signal.

```mermaid
flowchart LR
  Plan[Unchanged validation obligations] --> Run[Owned async command and deadline]
  Run -->|normal completion| Cleanup[Await owned cleanup]
  Run -->|timeout or interruption| Cooperate[Native and DB owners clean up]
  Cooperate -->|cleanup deadline exceeded| Force[Bounded owned-tree termination]
  Cooperate --> Failed[Failed validation]
  Force --> Failed
  Cleanup -->|complete and zero exit| Next[Next step or success stamp]
  Cleanup -->|failure| Failed
```

Execution and cleanup have separate bounded lifetimes: an interrupted step has
60 seconds for cooperative cleanup and a further 5 seconds for forced process
retirement. Native browser and LIVE
database owners observe the inherited deadline themselves, including on Windows,
where forced process termination cannot run JavaScript `finally` blocks. The
executor allows cooperative cleanup before its existing process-tree adapter
forces termination. A forced fallback reports resource cleanup as unconfirmed;
it must never claim that a database was disposed merely because a PID exited.
POSIX process groups do not include separately detached descendant groups;
their existing owners must perform and await their own cleanup.

Cypress's module API does not cancel its child process when a caller stops
awaiting its promise. The native runner therefore sets its CLI exit status
without calling `process.exit`: after interrupted preview cleanup, referenced
Cypress processes keep their owning wrapper alive. The bounded parent executor
can still retire that exact process tree. A rejected module promise alone is
not a browser-retirement receipt, and forced retirement remains failed and
unconfirmed for application-resource cleanup. This boundary is exercised with
the actual CLI completion block and a real held module child, not only with a
deferred JavaScript promise.

Native LIVE Cypress runs up to eight admitted specs per invocation on Windows
and Linux to bound heap growth. The runner preserves the selected order and
keeps the same database and services across all children. Each invocation must
return fully passing evidence for its exact set. A failed child stops admission
of the next batch. The [Linux failure and decision](https://github.com/dunay2/dvt/issues/4593)
cover the two shards that exhausted the heap with ten and eleven files.
The same per-process limit applies to controlled Cypress on Windows. The local
controlled Chrome command with three explicit
partitions uses up to two isolated processes against one preview. Each process
has its own evidence folders. A failure stops new work and the runner waits
for both processes to retire before closing the preview. The shared deadline
covers the entire run. LIVE batches execute in order under one provider lease.
Hosted and manual Docker execution keep their existing batch sizes.

Each completed step reports its identity, elapsed duration, exit/signal and
outcome. Timeout, cancellation, spawn errors and cleanup failures stop the plan;
a later zero exit during cleanup cannot change an interrupted step to success.
All CLI callers await execution and cleanup before writing a validation stamp.
An incomplete run writes no new success evidence. Validation errors and cleanup
errors remain visible together. Limits and injected signals may be shortened in
focused tests; malformed or unbounded limits fail before spawning a command.

This boundary is tested with deferred completions, timeout/abort races, actual
owned Node child trees, cooperative cleanup and unchanged unrelated processes.
Full native browser/DB acceptance remains a separate required closeout gate.

## Generated Docs Rule In PR Flow

If the slice touches planning/docs structure or workspace structure, run required generators before push:

- `pnpm docs:sync`
- `pnpm docs:status:generate --code-state-only` (DB-free local inventory when
  workspace source sets changed)
- `pnpm docs:publish` only when the PR requires explicit DB-backed publication
  acceptance; never commit the generated publication tree

Then run `pnpm verify:prepush` again.

## RC-C2 Intake Rule (Operational Friction)

When a cycle exposes repeated friction, capture synthesis in canonical review surface:

- [RC-C2 Operational Friction Intake Review](https://github.com/dunay2/dvt/blob/d3fe40beaa66bd8d98ae9397b76340ff5f895f21/docs/planning/reviews/ci-and-delivery/20260402-rc-c2-operational-friction-intake-review.md)

Use local logs only as input material (for example under `tmp/operational-logs/`).
Do not publish local logs directly under canonical `docs/planning/status/`.

## Completion Signal

A cycle is considered clean when:

- preflight ran before push
- `pnpm verify:prepush` passed
- first-red diagnosis used failed-job logs first (if red occurred)
- required planning surfaces were synchronized when applicable
