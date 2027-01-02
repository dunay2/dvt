---
title: CI Delivery Governance Component
status: Active
owner: Engineering / CI Governance
last_reviewed: 2026-11-12
---

# CI Delivery Governance Component

Owned concern: canonical CI delivery governance semantics for required workflow
gates, local reproduction commands, and the absorbed delivery action-plan state.

This component turns the CI Delivery Governance Consolidated Action Plan into a
current architecture contract instead of leaving each wave as an open planning
assertion.

## Public API

### Comparing component impact with hosted selection

The local comparison for `ClassifyChangedCiScope` reads the existing hosted
selection for a committed base and head. Its first contract is Canvas Transform
SQL. It compares consumers observed in Git with the implemented incoming
dependencies and verifying tests held in Planning DB. Both revisions contribute
evidence so a deletion cannot erase its own consumer. Tests must exist in the
candidate tree. An isolated Canvas port stylesheet exercises the existing Web
selector as a control.

```mermaid
flowchart LR
  D[Git diff] --> H[Existing CI and Web selection]
  D --> I[Contract imports at base and head]
  B[Planning DB owners, relations and tests] --> C[Compare by consumer]
  I --> C
  C --> R[Report required tests and reasons to widen]
  H --> R
```

Use `node tools/ci/explain-component-impact.mjs --base <sha> --head HEAD` in
the candidate checkout. Repeat `--file <tracked-path>` to model an isolated
change. The report labels an explicit file set as a scenario. It preserves
the hosted selection and reports discrepancies separately. An unknown consumer,
unverified dependency, missing test or unavailable authority widens the proposed
evidence to exhaustive validation. A possible import inside a collected test
adds that whole test to the obligations. This pilot produces a comparison for review.
Hosted jobs continue to consume their existing selector.

Design and acceptance cases are recorded in [issue #2926](https://github.com/dunay2/dvt/issues/2926).

### Selected Planning DB consumers

PR Quality consumes the existing `ClassifyChangedCiScope` outputs. The former
preparation condition also selected documentation-structure and global-governance
changes, even when inventory and integrity were both omitted. On PR #3878 this
spent 44 seconds preparing a database without a selected DB consumer.

```mermaid
flowchart LR
  O[Former docs or governance selection] --> U[Unused DB preparation]
  S[Canonical inventory selection] --> P[DB preparation]
  P --> I[Inventory and integrity consumers]
  N[PR without DB consumers] --> F[Selected filesystem and Git checks]
```

For PRs, preparation follows `planning_db_inventory_relevant`, the same existing
output consumed by inventory and integrity. Push and enabled manual validation
retain preparation. No check, scope classification, trusted credential boundary
or required outcome is removed. Unknown scope is not successful evidence.

`SYS-CI-WORKFLOW-CONTRACTS` is a finite proof family physically contained by
`SYS-CI-GOVERNANCE-ROOT`, not a product aggregate or the changed-slice executor.
Its reasons to change are workflow scheduling, required outcomes, trusted
authority/action pins and shared assertion diagnostics. The two existing
`node:test` entrypoints remain the sole catalog entries. Their internal case
modules each have one importing entrypoint; shared assertion and action-pin helpers
register no tests. All 31 original cases and their matrices remain required.

The regression evaluates parsed workflow conditions with canonical scope outputs:
selected DB consumers imply prior preparation, while unrelated PRs do not prepare.
Missing/malformed evidence, push/manual selection, result matrices, checkout,
release and security posture retain their independent contracts. This follows
the [finite consumer-preparation design](https://github.com/dunay2/dvt/issues/3879)
and native design `GH-3879-WORKFLOW-CONSUMER-PREPARATION`.

| Surface                                             | Owner               | Contract                                                                                                                                                                                  |
| --------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:ci-tools`                                | root `package.json` | Runs the CI-tool contract suite over `tools/ci/*.test.mjs` and `tools/ci/test/*.test.mjs`.                                                                                                |
| `.github/workflows/ci.yml` `CI tool contracts`      | CI - Code Quality   | Required CI-tool contract lane for pull requests, pushes to `main`, and manual workflow runs.                                                                                             |
| `.github/workflows/release.yml`                     | Release governance  | Runs Release Please with the mandatory trusted governance credential and repository-owned manifest/config so generated release PRs trigger required checks.                               |
| `.github/workflows/release-candidate-integrity.yml` | Release governance  | Classifies trusted PR metadata before mutation, assesses candidate code read-only, then exposes `Complete release candidate integrity check` as the sole required ruleset authority rail. |
| `.github/workflows/pr-labeler.yml`                  | PR metadata policy  | After PR Quality Gate completes, resolves the current PR to main and labels its files from the default-branch policy.                                                                     |
| `release-please-config.json`                        | Release governance  | Owns Release Please title/version behavior instead of relying on action defaults.                                                                                                         |
| `.release-please-manifest.json`                     | Release governance  | Owns the current release base version used by Release Please manifest mode.                                                                                                               |
| `CHANGELOG.md`                                      | Release governance  | Generated Release Please artifact; it is not hand-authored documentation and is ignored by changed-markdown lint.                                                                         |
| `tools/ci/release-candidate-integrity/`             | Release governance  | Pure candidate read model, check-publication service, and Git/GitHub adapters for exact-tree assessment, merge policy, and Checks API lifecycle.                                          |
| `.markdownlintignore`                               | Markdown governance | Records generated Markdown artifacts that changed-file markdownlint must not lint as hand-authored prose.                                                                                 |
| `scripts/lint-markdown-changed.cjs`                 | Markdown governance | Computes the changed Markdown read model after applying repository ignore policy before invoking markdownlint.                                                                            |
| `tools/ci/workflow-pattern-parity.test.mjs`         | CI governance tests | Semantic guard that proves the workflow still invokes `pnpm test:ci-tools` and shared scope policy emitters.                                                                              |
| `tools/ci/ci-delivery-governance-canon.test.mjs`    | CI governance tests | Canonical absorption guard for the local component guide, user stories, and mandatory proposal state.                                                                                     |
| `docs/guides/testing-and-ci-capabilities.md`        | CI documentation    | Operator-facing command map for reproducing local and remote delivery gates.                                                                                                              |

Command/query rail:

| Rail                                     | Type    | Bounded context                     | DDD owner                                     | Port / adapter                                                        | Negative guard                                                                                                                                                                     |
| ---------------------------------------- | ------- | ----------------------------------- | --------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ValidateCiDeliveryGovernanceCanon`      | query   | Repository delivery governance      | `CiDeliveryGovernanceCanon` read model        | `pnpm test:ci-tools` and `CI tool contracts` workflow lane            | Fails when the plan claims an absorbed gate is still open, or when component docs lose public API, invariants, transitions, consumers, diagrams, or user stories.                  |
| `ConfigureReleasePleasePreMajorState`    | command | Repository release governance       | `ReleasePleasePreMajorState` policy object    | `.github/workflows/release.yml` and Release Please action             | Fails when Release Please falls back to default `1.0.0` behavior or opens a PR title that violates the semantic PR title gate.                                                     |
| `GenerateReleaseCandidate`               | command | Repository release governance       | `ReleaseCandidateIntegrityGate`               | `PORT-CI-GENERATE-RELEASE-CANDIDATE` and Release Please action        | Fails before mutation when `RELEASE_GOVERNANCE_TOKEN` is absent; `GITHUB_TOKEN` fallback and generated PRs without required workflow runs are forbidden.                           |
| `ConfigureReleasePullRequestMergePolicy` | command | Repository release governance       | `ReleasePullRequestMergePolicy` policy object | GitHub repository settings and main ruleset                           | Fails when main permits plain merge or rebase, squash is unavailable, or squash bodies preserve internal branch commit messages.                                                   |
| `InspectReleasePullRequestMergePolicy`   | query   | Repository release governance       | `ReleaseMergePolicyAdapter`                   | `PORT-CI-INSPECT-RELEASE-PULL-REQUEST-MERGE-POLICY` and GitHub API    | Fails when policy identity cannot observe bypass actors or GitHub omits `bypass_actors`; unknown visibility is never equivalent to an empty bypass set.                            |
| `AssessReleaseCandidateIntegrity`        | query   | Repository release governance       | `ReleaseCandidateIntegrity` read model        | `pnpm release:candidate:check` and the trusted candidate workflow     | Fails on stale base/head identity, multiple candidate commits, version mismatch, post-1.0 versions, unexpected files, duplicate logical notes, or merge-policy drift.              |
| `ClassifyReleaseCandidateAuthority`      | query   | Repository release governance       | `ReleaseCandidateAuthoritySpecification`      | Trusted metadata CLI before every check-publication job               | Fails on missing identity, fork release candidates, release candidates outside `main`, or a fork product PR without a base-repository test merge SHA.                              |
| `PublishReleaseCandidateIntegrityCheck`  | command | Repository release governance       | `ReleaseCandidateCheckPublicationService`     | `PORT-CI-RELEASE-CANDIDATE-CHECK-PUBLISH` and GitHub Checks adapter   | Fails closed when the check is not opened and completed on the exact PR head SHA, candidate assessment receives write authority, or the final assessment failure is not published. |
| `ApplyPullRequestFileLabels`             | command | Repository collaboration governance | `PullRequestFileLabelPolicy` policy object    | `PORT-CI-APPLY-PR-FILE-LABELS` and `.github/workflows/pr-labeler.yml` | Fails when candidate code receives write authority, candidate configuration controls labels, or the trusted adapter checks out or executes candidate code.                         |
| `LintChangedMarkdownFiles`               | query   | Repository Markdown governance      | `ChangedMarkdownFileSet` read model           | `scripts/lint-markdown-changed.cjs` and `verify:prepush`              | Fails when generated Markdown artifacts are passed explicitly to markdownlint despite repository ignore policy.                                                                    |
| `AssessCodeQualityRequiredJobs`          | query   | Repository delivery governance      | `CodeQualityJobOutcomePolicy` read model      | `.github/workflows/ci.yml` required aggregate and GitHub job results  | Fails if a required job is failed, cancelled, or skipped without event/scope justification; `main` and manual runs must include `full-ci`.                                         |
| `ValidatePullRequestMetadata`            | query   | Repository delivery governance      | `PullRequestMetadataPolicy` policy object     | `.github/workflows/pr-quality-gate.yml` and existing Node validators  | Rejects an invalid title, excessive size, or short description before dependency setup; non-PR events skip only these PR-specific checks.                                          |
| `RestoreAndPersistTurboCache`            | command | Repository delivery governance      | `TurboCacheLifecyclePolicy` policy object     | `.github/actions/setup-node-pnpm/action.yml` and GitHub cache adapter | Fails when a repeated successful run has an immutable exact-hit write key, matrix writers collide, or cache absence can alter build correctness.                                   |

## Invariants

1. CI helper logic is merge-gated through the existing `CI - Code Quality`
   workflow; a parallel workflow surface is not introduced for the same intent.
2. The `CI tool contracts` lane runs `pnpm test:ci-tools`; workflow parity tests
   keep that wiring executable.
3. Shared scope decisions remain owned by `tools/ci/scope-config.mjs`,
   `tools/ci/emit-scope.mjs`, and `tools/ci/ci-scope-outputs.mjs`.
   The CLI acquires one committed diff/context per workflow and emits separate
   capability projections plus both matrices. No workflow invokes a second
   matrix reader. Projection booleans are read with `fromJSON`; same-named
   flags from distinct policy projections retain their own semantics. Package
   grouping in `tools/ci/package-test-matrix.mjs` has no Git or output side effects.
   The public scope module delegates pure package-manifest comparison to
   `package-json-scope.mjs` and mode-specific capability output to
   `workflow-scope-projection.mjs`. These modules acquire no Git facts and
   define no parallel path or command catalog. Unknown manifest shapes retain
   conservative fanout; the existing optional crypto-input scan remains lazy.
4. Generated-doc single-writer policy remains owned by
   `docs/generated-docs-policy.json` and its checker, not by the CI delivery
   action plan text.
5. The mandatory proposal may carry residual opportunities, but it must not
   describe already-absorbed gates as unimplemented current work.
6. Release Please MUST run from the repository-owned config and manifest while
   DVT is in pre-1.0 product development. Action defaults are not the release
   source of truth.
7. Generated Release Please changelog entries MUST NOT block changed-file
   markdownlint when their generated formatting differs from the repository's
   hand-authored Markdown style rules.
8. Each product PR merged into `main` MUST contribute one logical release
   identity. The active branch ruleset for `main` MUST allow only squash, with
   the PR title as the commit title and no internal commit list in the body.
   The repository can allow merge commits for the synchronization PR into
   `develop`. Configuration preserves that repository setting. Inspection
   requires all seven release checks from GitHub Actions on `main`.
9. The release candidate MUST descend from the exact current `main` SHA by one
   generated release commit and may change only the manifest, package version,
   and changelog. Unsupported extra-file strategies fail closed.
10. Package, manifest, and latest changelog versions MUST match and remain below
    `1.0.0` while the product is in pre-release development.
11. `Complete release candidate integrity check` is the required fan-in job
    loaded from the trusted PR base. Candidate code is checked out without
    credentials in a separate read-only assessment job and is inspected as Git
    data; it is never installed or executed in that workflow. The custom
    `Release candidate integrity` check is informational evidence only.
12. `All Checks Required for Merge` and
    `Complete release candidate integrity check` MUST both be strict required
    checks from GitHub Actions on the active ruleset. Product CI cannot be
    bypassed by an integrity-only success.
13. The candidate check result MUST be attached to the exact candidate head
    SHA; a green result from an older candidate revision is not release evidence.
14. Jobs that check out pull-request candidate code MUST remain read-only and
    credential-free. Pull-request metadata mutation is owned only by the trusted
    `pull_request_target` labeler workflow.
15. The trusted labeler MUST load policy from the base repository and MUST NOT
    check out or execute candidate code.
16. Pull-request scope assessment MUST use the immutable
    `github.event.pull_request.base.sha` already present in the shallow merge
    snapshot; it MUST NOT require an authenticated fetch after candidate code is
    checked out.
17. Pull-request authority MUST be classified from trusted event metadata before
    any job receives `checks:write`. Same-repository pull requests publish on
    their exact head SHA. Fork product pull requests publish on GitHub's
    base-repository test merge SHA so the required context is authoritative and
    does not mutate a foreign head.
18. A release-candidate branch MUST target `main` from the same repository. Its
    required check remains attached to the exact candidate head SHA; fork or
    non-main release candidates fail closed.
19. Release Please MUST use `RELEASE_GOVERNANCE_TOKEN`; an absent credential
    blocks before mutation and MUST NOT fall back to `GITHUB_TOKEN`.
20. Repository merge-policy evidence MUST include an explicit `bypass_actors`
    field. Omitted protected data is unknown authority, not an empty set, and
    MUST fail closed.
21. `InspectReleasePullRequestMergePolicy` returns an evidence envelope. The
    workflow composition boundary MUST project only its nested `policy` into
    `AssessReleaseCandidateIntegrity`; passing the envelope as domain policy is
    forbidden.

## Draft work and Code Quality fan-in

`AssessCodeQualityRequiredJobs` reads the event kind, draft state, affected
workspace and executable-contract scope, requested manual Markdown lint, and
the direct job outcomes. Its output is an explicit pass/fail assessment for
the existing `Code Quality Required for Merge` context. The
`CodeQualityJobOutcomePolicy` read model owns the expected result of each job;
the existing `ci.yml` job conditions and GitHub-script aggregate are the
application/adapter surfaces. The rail is **implemented** and read-only.
GitHub Actions provides the event and job results; no secret, tenant scope, or
new permission is involved. Each event is assessed on its own SHA. A draft may
skip expensive executable-contract and workspace preflight jobs, but a
`ready_for_review` event must rerun those jobs for the current SHA when scope
requires them. A skipped required job is a failure, not a success substitute.

The admitted baseline for the single test-owner cut runs product tests twice on
an automatic `main` push: Code Quality reaches `turbo run test` through
`ci:code`, while Test Suite runs the same product suites and engine coverage.
The existing aggregate already waits for `full-ci`; its required job names and
event-specific failure policy remain the authority for that workflow.

```mermaid
flowchart LR
  Main[Automatic main push] --> Full[Code Quality docs static checks and product tests]
  Main --> Tests[Test Suite product tests and coverage]
  Full --> Aggregate[Code Quality required aggregate]
  Tests --> TestAggregate[Test Suite required aggregate]
```

The shared `ci:code:static` delegate runs architecture dependencies, type checks,
and determinism lint. `ci:code` composes that delegate with `turbo run test`;
`ci:full` retains docs, the complete code baseline, and engine coverage. Static
checks run before product tests, including determinism lint, so their failures
stop the standalone baseline earlier without removing a validation obligation.

The existing `CheckArchitectureDependencyGuardWiring` fitness checks this
two-level delegation as fail-fast command chains. It normalizes horizontal
spaces and tabs, rejects CR/LF within either script, and requires the static checks followed by the existing product
test command; it does not require `arch:deps` to appear inline in `ci:code`.
Missing delegates, removed checks, lookalike text, error-masking operators and
cyclic aliases fail the fitness. This keeps the architecture obligation
reachable without duplicating the runtime command list or interpreting a
general shell language.

```mermaid
flowchart LR
  Code[ci:code] --> Static[ci:code:static]
  Static --> Arch[arch:deps]
  Arch --> Types[type-check]
  Types --> Lint[lint:determinism]
  Lint --> Tests[turbo run test]
```

An automatic `main` push selects `ci:docs` and `ci:code:static` in Code Quality.
Test Suite owns the product tests and coverage for that push. A manual Code
Quality dispatch selects `ci:full`, because dispatching one workflow does not
start the other. Reusing the package delegate keeps one static command list;
there is no additional runner, cache, or test-selection mechanism.

Static tool checks and scope detection remain on drafts, while heavy jobs wait
for reviewability. The aggregate waits for every direct job and accepts
`skipped` only when the event and scope explain it. Ready PRs require the
applicable preflight; push and manual runs require the existing `full-ci` job;
Markdown lint is required only for push or an opted-in manual run.

```mermaid
flowchart LR
  Main[Automatic main push] --> Static[Code Quality docs and shared static checks]
  Main --> Tests[Test Suite product tests and coverage]
  Manual[Code Quality manual dispatch] --> Full[ci:full docs static tests and coverage]
  Static --> Aggregate[Code Quality required aggregate]
  Full --> Aggregate
  Tests --> TestAggregate[Test Suite required aggregate]
  Aggregate -->|unexpected failure or skip| Reject[Fail]
  TestAggregate -->|unexpected failure or skip| Reject
```

Contract tests execute the actual aggregate script against draft, ready PR,
push, and manual job-result scenarios, including missing, skipped, failed, and
cancelled required jobs. They expand the real package delegates and event
expression to retain the full standalone baseline and one automatic test owner.
They also check that `converted_to_draft`
cancels an older run and `ready_for_review` launches the applicable validation.

## Early pull-request metadata rejection

`ValidatePullRequestMetadata` reads the title, changed-line counts, labels,
and body from the GitHub pull-request event. Its result is a validation pass or
failure, never a metadata mutation. The repository-delivery policy owns the
rules; the existing Node validators are its application ports and
`pr-quality-gate.yml` is the event adapter. The rail is **implemented** and
idempotent for a given event payload. It needs no tenant data, secrets, pnpm
install, or candidate-code execution; non-PR events do not supply PR metadata
and skip these checks. Negative tests cover invalid titles, oversize PRs,
short descriptions, and step-order regression.

Current state: a metadata failure may arrive only after dependency setup and
code, documentation, and architecture validation.

```mermaid
flowchart LR
  Checkout --> Install --> CodeChecks[Code and governance checks] --> Metadata[PR metadata checks]
  Metadata --> Reject[Possible rejection]
```

Target: after checkout, the same validators run with the runner's existing
Node. A rejected PR stops before the expensive setup; a valid PR continues
through every unchanged code and governance gate. This is a step-order change,
not a new policy or a reduction in validation coverage.

```mermaid
flowchart LR
  Checkout --> Metadata[Title, size, description via Node]
  Metadata -->|invalid| Reject[Fail job]
  Metadata -->|valid or non-PR event| Install[Existing setup and remaining checks]
```

## Turbo cache lifecycle

`RestoreAndPersistTurboCache` is a repository-delivery command, not a build
authority. Its input is the OS, workflow/job/variant identity, dependency and
toolchain configuration hash, run ID, and run attempt. Its output is a
best-effort restored `.turbo` directory and, after a successful job, a new
immutable cache entry. The shared setup action is the only application port;
GitHub cache is the outbound adapter. PR jobs use the same read-only repository
permissions as before and receive no new secret. A missing, evicted, or
incompatible cache must leave Turbo to recompute tasks from its own hashes.
The rail is **implemented**. Its input value objects are the producer identity,
configuration digest, and execution identity; its receipt is GitHub cache's
restore/save result, not a build-success claim. Cache writes are idempotent per
run attempt and isolated by producer; the latest compatible restore may be
eventually consistent. Only the shared setup action and its existing workflow
callers execute this rail. Contract tests cover static-key reuse, absent
restoration prefix, matrix collision, and the empty-cache build path.

Current state: a stable configuration-derived write key can hit exactly and
therefore cannot persist results produced later in that job.
The 2026-09-19 `Package Tests (plan-verifier)` run linked from issue #2930
restored the primary Turbo key, rebuilt all three tasks (`Cached: 0`), and
reported `not saving cache` after the exact hit. This is one observed run,
not a repository-wide timing average.

```mermaid
flowchart LR
  Job[Job builds new outputs] --> Exact[Stable cache key already exists]
  Exact --> Restore[Restore old .turbo]
  Restore --> Build[Turbo recomputes missing tasks]
  Build --> NoSave[Exact hit prevents new cache save]
```

Target: one stable restore prefix per producing job and matrix variant, with a
fresh write suffix per run and attempt. Different variants do not race to save
the same key. Configuration inputs remain in the prefix; Turbo's task hashes,
not the cache entry, decide whether restored results are valid. This is a
cache-lifecycle repair, not a new runner topology or a reduction in tests.

```mermaid
flowchart LR
  Job[Workflow job and variant] --> Prefix[OS + workflow + job + variant + config hash]
  Prefix --> Restore[Restore newest compatible prefix]
  Restore --> Build[Turbo validates task hashes and builds misses]
  Build --> Fresh[Save with run ID + attempt suffix on success]
  Fresh --> Next[Next compatible run can restore new outputs]
```

The contract test must reject a static write key, an absent restore prefix,
and package-matrix jobs without a distinct variant. It must preserve normal
build behavior when the cache is empty and retain the existing pnpm-store
cache independently of this change.

## Transitions

```mermaid
stateDiagram-v2
  [*] --> Planned: delivery action plan records residual gap
  Planned --> Implemented: workflow and tool tests land
  Implemented --> Canonized: component guide, user stories, plan state, and semantic guard align
  Canonized --> Regression: workflow loses CI tool lane or plan reopens absorbed work
  Regression --> Canonized: restore wiring and docs/test alignment
```

```mermaid
flowchart LR
  ProductPR[Product PR] -->|squash only| Main[main: one conventional identity]
  ProductPR -->|changed files only| TrustedLabeler[Trusted base labeler]
  TrustedLabeler --> Labels[PR metadata]
  Main --> ReleasePlease[Release Please + trusted governance credential]
  ReleasePlease --> Candidate[Release candidate PR]
  Candidate --> TrustedWorkflow[Trusted pull_request_target coordinator]
  TrustedWorkflow --> Authority[Classify trusted PR authority]
  Authority --> BeginCheck[Open check on authoritative publication SHA]
  BeginCheck --> Integrity[Read-only ReleaseCandidateIntegrity query]
  Integrity -->|valid exact tree| Check[Complete required check on candidate SHA]
  Integrity -->|any violation| Block[Fail closed]
```

```mermaid
sequenceDiagram
  participant Contributor
  participant Local as pnpm test:ci-tools
  participant Workflow as CI tool contracts
  participant Parity as workflow-pattern-parity.test.mjs
  participant Canon as ci-delivery-governance-canon.test.mjs

  Contributor->>Local: Run local CI-tool contract suite
  Local->>Parity: Prove workflow wiring and shared scope policy
  Local->>Canon: Prove plan/component/user-story canon
  Contributor->>Workflow: Open PR or push to main
  Workflow->>Local: Execute same command in CI
  Workflow-->>Contributor: Merge-gate result
```

```mermaid
sequenceDiagram
  participant Main
  participant RP as Release Please
  participant GitHub
  participant Workflow as Trusted base workflow
  participant Gate as ReleaseCandidateIntegrity
  participant Publisher as CheckPublicationService

  Main->>RP: push with one squashed identity per PR
  RP->>GitHub: create or update release candidate with trusted credential
  GitHub-->>Workflow: exact base/head/merge SHA and repository identity
  Workflow->>Workflow: classify authority with read-only trusted code
  Workflow->>Publisher: begin(authoritative publication SHA)
  Publisher->>GitHub: create in-progress required check
  Workflow->>Gate: immutable Git objects and projected merge policy
  Gate->>Gate: assess tree, versions, files and logical notes
  Gate-->>Workflow: deterministic pass/fail result
  Workflow->>Publisher: complete(head SHA, pass/fail)
  Publisher->>GitHub: verify identity and complete the sole required check
```

## Consumers

- CI maintainers use this component to decide whether delivery-governance work
  belongs in workflow wiring, shared scope tooling, docs governance, or
  planning state.
- Contributors use `pnpm test:ci-tools` as the local reproduction command for
  the CI-tool contract lane.
- Planning agents use the mandatory proposal only for residual work after the
  absorbed gates are checked against this component.
- Reviewers use the semantic tests to reject regressions that would otherwise
  look like harmless documentation drift.

## Fowler Analysis Summary

Improved patterns:

- Replaced advisory CI policy with an executable **Service Layer** around the
  `CI tool contracts` lane.
- Converged duplicated scope semantics behind shared scope emitters.
- Promoted generated-doc ownership into a named policy instead of treating
  broad generated outputs as incidental files.
- Replaced commit-history interpretation drift with one PR identity per squash
  commit and an explicit candidate **Specification** evaluated by a pure query.
- Kept GitHub and Release Please behind adapters; the domain rule does not parse
  workflow YAML or call the network.
- Isolated write authority behind a trusted adapter so candidate validation and
  pull-request mutation no longer share one execution context.
- Split check publication into an application service and a GitHub Checks
  adapter; workflow jobs coordinate the lifecycle without owning API semantics.

Anti-patterns removed or bounded:

- **Duplicate semantics**: workflow-specific path lists are no longer the
  planning source of truth for already-shipped gates.
- **Documentation drift**: the action plan now distinguishes absorbed gates
  from residual opportunities.
- **Test-only confidence**: the new guard validates semantic component
  structure and proposal state, not only a thin workflow string.

Future opportunities remain in residual plan items such as the strict pre-push
type-check selector, lifecycle-policy automation, and any remaining
merge-hotspot reduction.

<a id="section-ci-delivery-governance-user-stories"></a>

## CI Delivery Governance User Stories

Owned concern: user-facing scenarios for the CI delivery governance component
and its mandatory-plan absorption state.

### Stories

#### US-CDG-001 - Contributor Reproduces CI Tool Contracts Locally

As a contributor changing CI helpers, I want one local command for CI-tool
contract checks so that I can reproduce the merge gate before pushing.

Acceptance:

- `pnpm test:ci-tools` runs the semantic CI helper suite.
- The same command is invoked by the `CI tool contracts` lane.
- Failures identify the policy surface that drifted.

#### US-CDG-002 - Reviewer Trusts The Required Workflow Gate

As a reviewer, I want workflow parity tests to prove the CI-tool lane remains
wired so that review does not depend on visually inspecting YAML.

Acceptance:

- `workflow-pattern-parity.test.mjs` asserts `run: pnpm test:ci-tools`.
- The test also asserts shared scope emitters remain wired into CI.
- Removing the lane fails local and CI validation.

#### US-CDG-003 - Planner Avoids Reopening Absorbed Work

As a planning agent, I want the mandatory CI delivery plan to label absorbed
items so that I do not create duplicate next tasks for shipped gates.

Acceptance:

- `CDG-W4-1` is marked `Absorbed`.
- The plan points to the component doc and semantic guard.
- Residual items remain explicit instead of hidden.

#### US-CDG-004 - Operator Finds The Current Component Boundary

As a CI operator, I want a local component guide with API, invariants,
transitions, and consumers so that I can reason about delivery-governance
changes without scanning workflows first.

Acceptance:

- The component doc includes a public API table.
- Invariants separate workflow gates, scope policy, generated-doc ownership,
  and planning posture.
- Mermaid diagrams explain state and CI flow.

#### US-CDG-005 - Architecture Guard Prevents Plan Drift

As an architecture reviewer, I want a semantic guard over the canon so that
documentation cannot drift back to open-work language for absorbed gates.

Acceptance:

- `ci-delivery-governance-canon.test.mjs` checks component guide structure.
- The same test checks user stories and Fowler analysis.
- The same test checks the mandatory proposal declares the current canon.

> Acceptance scope status: Active. Owner: Engineering / CI Governance.
