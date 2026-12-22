---
title: Frontend Test Governance Component
status: Active
owner: Frontend / CI
last_reviewed: 2026-11-08
planning_type: architecture
---

# Frontend Test Governance Component

## Purpose

Own the `@dvt/web` Vitest execution boundary and keep frontend tests visible as
test support rather than production source.

Owned concern: `WebVitestSuiteCatalog` is the semantic owner for web test suite
assignment, package-level web test commands, and the dedicated GitHub Actions
web test lane.

This component does not own product behavior, Cypress browser flows, backend
contract validation, or engine determinism tests.

Its native component identity is `SYS-CI-WEB-TEST-SUITES`, with
`WebVitestSuiteCatalog` and `WebVitestChangedSuiteRouter` as the existing owned
objects. The catalog remains declarative; configuration, classification and
changed-plan composition have explicit owners under `apps/web/vitest/`.
Generic repository validation orchestration belongs to
`SYS-CI-CHANGED-SLICE-VERIFICATION`, which consumes the Web adapter without
owning the package's suite semantics.

## Governing Sources

- [web component](./index.md)
- [Testing and CI Capabilities](../../../guides/testing-and-ci-capabilities.md)
- [Web Vitest changed-suite router](./web-vitest-changed-suite-router-component.md)

## Public API

<!-- markdownlint-disable MD060 -->

| Surface                             | Type           | Responsibility                                       |
| ----------------------------------- | -------------- | ---------------------------------------------------- |
| `WEB_VITEST_PRIMARY_SUITE_NAMES`    | constant       | Names primary non-overlapping web test suites.       |
| `WEB_VITEST_FOCUS_SUITE_NAMES`      | constant       | Names allowed overlapping focus suites.              |
| `WEB_VITEST_SUITES`                 | catalog        | Defines include and exclude rules for each suite.    |
| `createWebVitestConfig`             | function       | Builds Vitest config from the suite catalog.         |
| `classifyWebVitestFile`             | function       | Classifies a test file into primary and focus lanes. |
| `pnpm --filter @dvt/web test`       | command        | Runs the governed web primary-suite composition.     |
| `pnpm test:web:ci`                  | command        | Runs governed web primary suites.                    |
| `pnpm test:web:changed`             | command        | Runs the changed-file web suite route.               |
| `pnpm --filter @dvt/web test:watch` | manual adapter | Watches the complete catalog for local development.  |
| `Web Frontend Tests`                | CI job         | Runs changed PR routing or full primary suites.      |

<!-- markdownlint-enable MD060 -->

## Local Watch Entry

`test:watch` is the local interactive adapter of the existing
`WebVitestSuitePartition` command, owned by `SYS-CI-WEB-TEST-SUITES` and its
runtime responsibility. It invokes Vitest with `vitest.config.ts`, whose `all`
configuration comes from the same catalog and runtime builder as the run modes.
In a local development session, Vitest watches changes and reruns affected tests;
the developer ends the session with Ctrl+C.

This entry provides continuous development feedback. Its output does not replace
the finite `*:run` delegates, changed-suite verification, or the required CI
result. The changed/full CI planner never selects watch mode. It does not define
another suite catalog, runner or command/query rail.

## Invariants

- Every web Vitest file belongs to exactly one primary suite.
- Focus suites may overlap with primary ownership only when they are explicitly
  listed in `WEB_VITEST_FOCUS_SUITE_NAMES`.
- Catalog overlap does not require duplicate execution: the changed-suite plan
  absorbs a Canvas focus run only into its complete primary equivalent, with
  file containment and execution-configuration equivalence guarded by tests.
- After complete admission, the execution adapter can also absorb the
  Presentation members of mixed focus suites into a complete Presentation run.
  It acquires the current source-test inventory only for that conjunction and
  compares every configured execution setting except include/exclude membership.
  Residual files retain their original focus config through exact batches.
  Missing or malformed evidence, unreadable inventory, source symlinks or
  configuration differences preserve the original obligation. Browser-only
  phases and plans without that conjunction acquire no additional inventory.
- Feature-owned focus suites may narrow local feedback loops without changing
  primary suite ownership.
- Architecture tests are excluded from unit and presentation suites.
- The `unit` and `architecture` primary suites and their `canvas-unit` and
  `canvas-architecture` focus suites default to Node. Tests that exercise browser
  APIs, browser-backed persistence, or browser-derived language explicitly
  declare `@vitest-environment jsdom`; the declaration applies in both primary
  and Canvas focus routes. Presentation, mixed Canvas, other focus suites, and
  the aggregate watch config retain jsdom. Environment selection does not
  change file ownership or changed-suite routing.
- Configs whose default environment is jsdom select the `browser` package
  export condition. Presentation tests must exercise real browser registration
  and interaction effects rather than a package's server-rendering entry.
  Node suite configs retain their default resolution conditions. This belongs
  to `createWebVitestConfig`, without package aliases, dependency mocks or a
  separate test configuration; suite ownership and worker isolation stay intact.
- Tests using `installWorkspaceScopeHarness` explicitly declare jsdom because
  the harness updates the real persisted session store. The catalog architecture
  guard checks this dependency. Localized presentation-model tests likewise keep
  their browser environment; Node's host-language default must not change their
  expected copy across contributor operating systems.
- Every CI file retains an isolated fork. The GH-2900 experiment found that
  ten-file shared-fork batches introduce presentation-test interference; bounded
  memory alone is not sufficient evidence to remove isolation. See the
  [benchmark evidence and closeout in issue #2900](https://github.com/dunay2/dvt/issues/2900).
- The `Web Frontend Tests` matrix keeps separate Vitest and browser obligations.
  Full hosted Vitest coverage uses five independent groups: `unit`, `architecture`
  and `presentation-1` through `presentation-3`. The three Presentation jobs use
  native thirds of the same suite. Ordinary PRs reuse those groups for selected
  complete primary commands and a `changed` group for focus suites and exact-file
  batches. Empty groups do not build or execute test dependencies. Each group has
  a distinct job/cache identity; matrix fail-fast remains disabled and the
  existing required aggregate requires every selected result.
- Ordinary web pull requests route through the same `pnpm test:web:changed`
  plan with `--phase=vitest` or `--phase=browser`. Hosted Vitest groups use
  `--vitest-group` only after complete plan validation; its omission preserves
  the complete local command plan. Local default execution
  remains both phases, and browser admission is never replaced by Vitest.
  The local prepush adapter may select `--phase=push-readiness` for a positively
  admitted product frontier: the same complete plan is validated first, with
  its Vitest plan and declared host-native proof executed locally. All selected
  hosted scenarios remain mandatory. Native/toolchain/unknown inputs keep full
  local execution; see the Local Changed Files Gate contract.
- Pushes to `main`, manual workflow runs, and root-build-sensitive PRs distribute
  the existing `test:web:ci` primary-suite composition across the five groups.
  The workflow invokes the existing package delegates; their union must execute
  each primary suite exactly once. Local `pnpm test:web:ci` remains complete.
- The package default `test` command delegates to the same primary-suite
  composition as `test:web:ci`, so root `turbo run test` and the dedicated web
  CI lane exercise the same governed coverage instead of parallel web routes.
- CI Vitest configs bound worker count, worker old-space capacity, and hosted
  runner fork topology in the suite catalog so full web coverage avoids worker
  OOMs and retained fork queues.
- Hosted CI web Vitest routes must also export the same Node old-space value as
  `NODE_OPTIONS` at the workflow step boundary. That keeps the actual Vitest
  parent and forked worker processes aligned when GitHub runners execute
  the primary-suite delegates or root `turbo run test` through `pnpm ci:full`.
- Each `Web Frontend Tests` variant retains a 25-minute budget: Vitest no
  longer consumes the browser lifecycle's deadline. The CI worker cap still
  trades parallelism for memory and process-exit stability; ordinary PRs remain
  on changed-suite routing. This is not a timeout increase or evidence waiver.
- [Post-import Python revisions](https://github.com/dunay2/dvt/issues/4314#issuecomment-7899795502)
  use the available protected runtime. A Node fixture writes one fixed Python
  example to an existing model folder in the runner's disposable workspace.
  It accepts neither file names nor content from the browser, refuses links,
  ambiguous projects and overwrites, and grants no additional product file
  access. The runner owns disposal. The proof checks a new import and an
  adopted project against the same physical files before running independent
  SQL on PostgreSQL.
- Each Cypress Flow and dbt exercise is owned by its real runtime. The
  protected graph, source, save and file exercises need the available
  worker. The shared frame sampler also has a controlled consumer. Validate
  the physical helper closure and the independent keyboard and graph
  consumer lists when admitting a new proof.
- [The analytical worksheet bank](https://github.com/dunay2/dvt/issues/4153#issuecomment-7909384267)
  runs in native Chrome with
  `node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/sql/sql-worksheet-analytics-live.cy.ts`.
  Only this selection adds the synthetic sales view and dimensions to the
  disposable database. Use the existing protected session, an empty Flow
  and a real connection. Run the original SELECT in the worksheet, prepare
  and confirm it, then open the saved model and compare its sample with the
  execution receipt. When the worksheet becomes hidden, its [detached tooltip](https://github.com/dunay2/dvt/issues/4153#issuecomment-7909950549)
  must leave Flow tabs usable by ordinary clicks. Match the persisted revision, semantic plan and field
  identities. Both calls run against the same immutable data, including a
  customer with no sales. Leave the guarded lab database intact.
  Persist every confirmed model and compare its authorized preview with
  the matching prefix of the worksheet output at its reported cap. For
  complete equivalence, execute the model's PostgreSQL projection through
  the same worksheet command and compare all columns, types, ordered rows
  and multiplicities with the original statement, with a limit above both
  result sizes. A truncated full execution fails the proof.
  [The contrast cases](https://github.com/dunay2/dvt/issues/4480#issuecomment-7929510422)
  keep the twenty originals intact. During setup, a read-only PostgreSQL session
  checks fixed results for six contrasting inputs and their faulty variants.
  Only the unguarded division may raise SQLSTATE 22012. The browser checks the
  positive cases against the same expectations and records one receipt per model.
  The demo variant of Q11 alone permits an empty result with its declared column.
  Q03, Q13, Q16 and Q19 also exercise both customer populations.
  [On return to Flow](https://github.com/dunay2/dvt/issues/3766#issuecomment-7930258023),
  the pointer must reach the requested card and its sample action without a
  test-driven camera adjustment.
  [Protected model inspection](https://github.com/dunay2/dvt/issues/4481#issuecomment-7945530456)
  reuses that journey. For each of the two Q05 conditionals, require both
  tied January winners, second place and the six remaining rows, then compare
  the stored projection with the worksheet. Verify the selected operation by
  relation identity, model, plan digest, revision and complete values. Change
  between two filters with identical headers. Selection alone withdraws stale
  rows without requesting new data. Refresh repeats the selected request.
  Opening the green output binds the root and shares its sample with the
  inspector. Check input origins and cancel an edit of an imported grouping
  and window before comparing the unchanged projection.
  [The two-window proof](https://github.com/dunay2/dvt/issues/3824#issuecomment-7947414359)
  extends a reopened LEFT JOIN model through the occupied output port. Use
  the same pointer and form as the connected pipeline proof, then read the
  acknowledged draft and reload it. Require two different saved window IDs.
  Compare the nine intermediate rows and four final rows as multisets with
  their respective schemas. Check the nullable family, ranks and exact amounts.
  Request and refresh each selection, return to the first, and reject reads
  caused by navigation. Keep the inspector and the lower sample on the same
  receipt. Neither a camera reset nor a test-only draft write can establish
  this proof.
  The [Spanish pane proof](https://github.com/dunay2/dvt/issues/4481#issuecomment-7946516072)
  also records the project tree, comparison, model inputs and field provenance
  in a short viewport. Inspecting a field must not write or request data.
  [The lateral companion](https://github.com/dunay2/dvt/issues/4157#issuecomment-7910285832)
  also checks the best sale per customer. A customer with no sales survives
  only the LEFT variant, with a NULL sales key and amount.
  [The integer CASE companion](https://github.com/dunay2/dvt/issues/4156#issuecomment-7910969064)
  compares a conditional count of sales, a missing ELSE, explicit zero and NULL
  branches, and a bigint amount in the same model. Match the names, types
  and rows before preparation and after reopening.
- The typed PostgreSQL JOIN proof creates two source tables only in the
  selected closure's disposable database. Use native Chrome with
  `node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/canvas/canvas-postgres-typed-join-live.cy.ts`.
  Import both inputs through the authenticated dialog, connect the Reads,
  reload, preview and publish the same model. Match the exact result bag
  and the destination column types against the scoped publication token.
  A controlled editor response cannot establish database fidelity.
- [Publish a saved native model](https://github.com/dunay2/dvt/issues/3747#issuecomment-7914200605)
  with `node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/native-model-publication-live.cy.ts`.
  From a complete SQL inspection, create the derived project, check its
  physical source and exact decimal result in PostgreSQL with dbt Core,
  then verify the model identity and project files again after reload.
- For [managed local dbt Git](https://github.com/dunay2/dvt/issues/3747#issuecomment-7912322772), use
  `node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/dbt-project-git-live.cy.ts`
  against an isolated development scope. Review the saved sources, commit in
  the project, verify file history and run dbt Core on the saved project.
  This proof requires Git and establishes no external Git remote.
- For the [formula comparison](https://github.com/dunay2/dvt/issues/3124#issuecomment-7911882615), use
  `node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/canvas/canvas-formula-lineage-live.cy.ts,apps/web/cypress/e2e/dbt/dbt-formula-equivalence-live.cy.ts`
  with native Chrome and the isolated PostgreSQL and dbt profile. The Canvas
  proof creates and reopens `COALESCE(TRIM(client_id), country)`, checks
  both field identities and reads rows without a Run. The dbt proof builds
  a model with a local macro on the same client data and additional rows for
  missing, padded, blank and duplicate values. Compare its text column with
  the PostgreSQL projection of the reopened Canvas expression using only
  those two input fields. Check both against independent expected rows.
  A match is evidence for this expression and provider only. Keep the macro
  under dbt file authority and the typed expression in the Substrait plan.
  Never expand arbitrary Jinja in the formula editor.
- The [Airflow exercise](graph/dbt-project-import-and-source-authority-component.md#orchestrate-an-admitted-run-with-apache-airflow)
  uses the available Temporal worker and native Chrome. Run
  `node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/dbt-airflow-live.cy.ts`
  with `DVT_SELECTED_CLOSURE_CYPRESS_RUNTIME=native` and a Linux Docker
  engine. Only that selected spec can request the fixed Airflow proof.
  The launcher owns the disposable identity and the API address.
  The Docker client uses a pinned official image with a read-only root
  filesystem, a read-only DAG file and memory-backed state. Pass the
  temporary proof credentials over standard input. Never forward a user
  profile or Docker socket. Reject an unknown origin, invalid lease or
  unexpected result before reporting acceptance. Keep the public receipt
  decoder independent of the process that handles the disposable token.
- The ephemeral API started by the selected-closure proof has an empty
  local dbt package approval list unless the selected specs include the
  exact package exercise. That exercise pins the reviewed name, version and
  digest independently of the files submitted by the browser. The proof
  never inherits operator approvals or changes the application default.
- Test support under `apps/web/src/testing/**` remains test-only and must not
  become a production adapter surface.
- `vitest*.config.ts` files are adapters over the suite catalog. They do not own
  suite partition semantics.

## Transitions

```mermaid
stateDiagram-v2
  [*] --> FileChanged
  FileChanged --> Classified: classifyWebVitestFile
  Classified --> PrimarySuite: unit/presentation/architecture
  Classified --> FocusSuite: optional focus overlap
  PrimarySuite --> PackageCommand: test:ci
  FocusSuite --> ChangedCommand: test:changed
  PackageCommand --> CiLane: Web Frontend Tests full route
  ChangedCommand --> CiLane: Web Frontend Tests PR route
  CiLane --> Evidence: GitHub check result
```

## Consumers

- Local developers use `pnpm --filter @dvt/web test:unit`,
  `test:presentation`, `test:architecture`, `test:canvas`, `test:monaco`, and
  `test:shell-session`, and `test:workspace-services`.
- GitHub Actions uses `pnpm test:web:changed` once per selected phase/partition
  for ordinary web pull requests. Full hosted Vitest groups consume the same
  primary-suite delegates as local `pnpm test:web:ci`.
- Architecture tests use `classifyWebVitestFile` to prevent suite drift.
- Planning and closeout evidence cite the named web test lane instead of an
  implicit generic test step.

## Component Flow

```mermaid
flowchart LR
  Tests["apps/web/src/**/*.test.*"] --> Catalog["WebVitestSuiteCatalog"]
  Catalog --> Configs["vitest*.config.ts"]
  Configs --> Scripts["apps/web package scripts"]
  Scripts --> Root["Local pnpm test:web:ci"]
  Scripts --> Full["Hosted unit + architecture / presentation"]
  Scripts --> Changed["pnpm test:web:changed"]
  Full --> CI["Web Frontend Tests"]
  Changed --> CI
  Support["apps/web/src/testing/**"] --> Tests
```

## Negative Rules

- Do not add a second web suite catalog.
- Do not run web tests only through the generic `Run Tests` job.
- Do not classify test harnesses as runtime services.
- Do not add route-specific CI commands when a suite or focus-suite entry can
  express the same intent.

<a id="section-frontend-test-governance-user-stories"></a>

## Frontend Test Governance User Stories

### F-14 Stories

#### Story 1 - Local frontend developer runs targeted suites

As a frontend developer, I want named web test suites so that I can run the
smallest meaningful Vitest lane without guessing file globs.

Acceptance:

- `pnpm --filter @dvt/web test:unit` runs TypeScript unit tests.
- `pnpm --filter @dvt/web test:presentation` runs TSX presentation tests.
- `pnpm --filter @dvt/web test:architecture` runs semantic architecture tests.
- Each command uses `test:deps` before raw Vitest execution.

#### Story 2 - Reviewer sees a dedicated web check

As a reviewer, I want a `Web Frontend Tests` check so that frontend test status
is visible without opening the generic `Run Tests` log.

Acceptance:

- `.github/workflows/test.yml` contains a `web-frontend-tests` job.
- The job runs `pnpm test:web:changed` for ordinary web pull requests.
- Full hosted routes run Unit and Architecture once each and partition Presentation
  into the complete, disjoint native shards `1/3`, `2/3` and `3/3`, retaining their
  existing configs. Their union equals the complete `pnpm test:web:ci` composition.
- The generic affected-package job no longer owns the web test step.

#### Story 3 - Test support remains test-only

As a maintainer, I want harnesses and doubles to be documented as test support
so that they are not mistaken for production adapters.

Acceptance:

- `apps/web/src/testing/**` is documented by the component guide.
- Test doubles remain consumers of test files, not product services.
- Architecture tests fail if the component guide disappears.

#### Story 4 - Suite drift is rejected

As a CI owner, I want suite classification to fail closed so that new test files
cannot bypass the governed web lanes.

Acceptance:

- Every `apps/web/src/**/*.{test,spec}.{ts,tsx}` file maps to one primary suite.
- Focus suites may overlap only through explicit focus-suite registration.
- Architecture tests assert package scripts, config files, docs, and workflow
  wiring together.

#### Story 5 - Future suite partitioning has a safe extension point

As the owner of F-14-A, I want this boundary to be stable so that changed-file
routing can later pick the smallest safe suite without changing product code.

Acceptance:

- F-14 does not introduce changed-file routing.
- F-14-A can extend `WebVitestSuiteCatalog` and CI tooling without inventing a
  second frontend test taxonomy.

> Acceptance scope status: Active. Owner: Frontend / CI.
