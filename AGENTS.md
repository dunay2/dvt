# AGENTS.md

This repository does not rely on agent memory as a governance mechanism.
The repository itself is the source of truth.

## Mandatory Startup For Every Task

Before analysis, coding, Git actions, or planning, the agent MUST:

1. Read `docs/planning/status/governance-document-rule-inventory.md`.
2. Identify the documents, ADRs, contracts, and workflow rules that apply to
   the task.
3. Start the first user-visible update with this exact sentence:

`*** Plan-driven. Outcome-agnostic.***`

1. Immediately after that sentence, name the governing sources being used for
   the task.

If the agent has not read the inventory first, it MUST stop and do that before
continuing.

## Working Standard

The agent MUST work from canonical repo governance, not from convenience or
local shortcuts.

The agent MUST:

- treat ADRs, contracts, execution-model rules, CI rules, and documentation
  structure as part of the requirement
- prefer root-cause analysis over symptom masking
- keep docs, config, code, tests, and CI behavior aligned
- work on the real affected system, not on a reduced local story that hides
  integration impact
- work doc-driven first when the slice changes behavior, architecture,
  contracts, workflows, or planning posture
- produce diagrams of the current state and solution-rationale material before
  implementation when the slice needs design clarification
- start TDD only after the governing documentation, diagrams, and solution
  rationale are materially in place for the active slice

The agent MUST NOT:

- bypass hooks, skip checks, or use `--no-verify` style shortcuts unless the
  user explicitly asks for it and the risk is stated first
- relax lint, type, test, or quality rules just to get green output
- introduce hidden debt, silent rule downgrades, or undeclared process changes
- present partial wiring, placeholders, or fake implementations as complete
  work

## Command And Query Rail Rule

Before implementing or documenting externally observable behavior, the agent
MUST identify the governing command or query rail in the owning bounded context.

If no rail exists, the agent MUST add or update the catalog before
implementation. The catalog entry must name whether the behavior is a command or
query, the owning bounded context, the DDD object or read model, the application
port, the adapter surface, scope and authorization rules, and negative tests.

The canonical repository rule is:

- `docs/architecture/command-query-rail-governance.md`

The agent MUST NOT create parallel commands, queries, services, route handlers,
mock semantics, or documentation names for the same product intent. Reuse the
existing rail when the intent already exists.

## Architecture And Design Consultation Rule

After the mandatory startup and before consulting architecture or design beyond
the governance inventory, the agent MUST query the Planning DB authority:

```bash
pnpm planning:db:query architecture-designs --limit 100
```

The agent must use the returned design identities, component relations, and
canonical evidence paths to select any repository documents it reads next. It
must not treat a filesystem search or a generated documentation page as the
architecture authority. If the existing Planning DB authority is unavailable or
stale, fail closed and report it; do not rebuild it as a side effect of
consultation. `planning:db:import` is an explicit bootstrap or recovery
operation, not a routine startup step.

Documentation publication is an explicit operation. Run `pnpm docs:publish`
only when publication is requested or required by a documentation-publication
gate. `docs:serve` and `docs:build` do not generate documentation; they consume
the previously assembled untracked publication tree and fail if it is absent.

## Operational Playbooks

Use these as procedural complements to this file. They do not override rules in
`AGENTS.md`.

- `docs/guides/ai-work-protocol.md` - AI-assisted work execution procedure.
- `docs/guides/pr-preflight-and-ci-triage.md` - current preflight, branch
  hygiene, conflict resolution, and failed-check diagnosis.
- `scripts/hygiene.ps1` - standard diagnostics/cleanup/preflight helper.

## Git Commit Format Rule

**Always use the commit helper. Never call `git commit -m` directly.**

```bash
pnpm commit <type> <scope> "<Subject>"
```

Valid types: `feat` `fix` `docs` `style` `refactor` `perf` `test` `build` `ci` `chore` `revert`

Valid scopes: `engine` `adapters` `temporal` `conductor` `state-store` `contracts` `planner` `docs` `ci` `deps` `release` `api` `web`

The helper enforces sentence-case, no trailing dot, and max 100-char header automatically.

Examples:

```bash
pnpm commit fix api "Prevent plan-URI leakage to unauthorized callers"
pnpm commit feat engine "Add cancellation support to WorkflowEngine"
pnpm commit chore ci "Upgrade Node to 22.x in workflow files"
pnpm commit docs docs "Add how-to-add-tasks guide"
```

## Host Execution Capability Rule

Repository Markdown does not grant host, sandbox, filesystem, network, or
privilege-escalation permissions.

When a required command is permission-sensitive, the agent MUST:

- use only execution capabilities explicitly available in the current host;
- use an explicit escalation mechanism only when the host exposes and permits
  one for that command;
- keep hooks and validation enabled;
- report permission or environment failures rather than teaching a bypass;
- distinguish an environment failure from a product failure using the available
  evidence.

Known environment-specific symptoms such as `.git` lock failures or `spawn
EPERM` may justify using a host-supported execution mode, but this file does not
assert that such a mode exists in every agent environment.

## Required End-Of-Task Validation

For code, config, test, CI, or documentation changes, the agent MUST finish by
running the relevant validation commands for the touched scope and MUST include
the lint/pre-push gate in that validation baseline.

At minimum, this means:

- package-level tests, lint, and type-check commands for the changed scope
- `pnpm verify:prepush` before claiming the slice is ready, unless the user
  explicitly limits validation and that limit is reported

Use the [PR preflight guide](docs/guides/pr-preflight-and-ci-triage.md#pull-request-targets)
to select the PR destination for local readiness. The pre-push hook stays enabled.

- Daily integration targets the shared `develop` branch. Both local readiness
  and GitHub check the candidate diff, formatting and lint without connecting
  to a database or running feature mechanization. Require a successful
  `Develop readiness` result for the current candidate before merge.
- Release promotion targets `main`. Apply its governed pre-push plan, including
  the selected native and browser proof. Require the current candidate's
  hosted release checks and fresh local Planning DB implementation evidence
  for its exact base and head. A successful develop check proves only daily
  integration readiness.

Merge through a non-draft PR. See the
[Local Changed Files Gate](docs/architecture/components/ci-governance/local-changed-files-gate-component.md#push-readiness-and-merge-acceptance)
for the evidence owned by each route.

## Prettier Pre-Commit Behaviour

Prettier runs as part of `lint-staged` inside the **pre-commit** hook, not
pre-push. lint-staged auto-formats staged files and re-stages them. If the
formatter modifies a file after staging, the commit succeeds with the
auto-fixed version — no manual re-stage is needed.

**Do not run a separate `prettier --write` pass before committing.** The hook
handles it. If a push fails citing Prettier, the cause is a file that was
committed while bypassing the pre-commit hook; fix it with a follow-up commit
that runs `pnpm format:changed` (if it exists) or stages and recommits the
affected files.

`pnpm verify:prepush` checks formatting; it does not apply Prettier. For PR
closeout, commit first with the helper so the pre-commit hook can format and
re-stage files, then run `pnpm verify:prepush` against the committed,
hook-normalized tree. "Before PR" does not mean "before commit".

## ARC-0 Fast Path

Classify the complete proposed diff with the existing evaluator before selecting
ARC artifacts:

```bash
GIT_BASE=origin/main GIT_HEAD=HEAD node tools/ci/arc-check.mjs
```

Use the fast path only when the returned JSON contains all of these values:

```json
{
  "effectiveArcLevel": "ARC-0",
  "requirements": {
    "evidenceDoc": false,
    "riskUpdate": false,
    "rolloutNotes": false,
    "compatMatrix": false
  }
}
```

ARC-0 omits only ARC-specific artifacts. Do not manufacture an evidence document,
risk entry, rollout note, or compatibility matrix for that classification. Other
applicable contract, mechanization, and evidence obligations still apply.

Both paths retain affected tests, lint, typecheck/build as applicable, formatting,
enabled hooks, and `pnpm verify:prepush` before review and integration. A declared
ARC level cannot lower the policy result. A small, typing-only, or documentation
change is not an exemption from a matching path trigger.

These examples illustrate the unchanged policy; `.arc-policy.yaml` and the
evaluator, not this table, determine each complete diff:

| Example diff                                                   | Required classification                                          |
| -------------------------------------------------------------- | ---------------------------------------------------------------- |
| Isolated app typing or test/tool cleanup outside trigger paths | ARC-0 only when the evaluator confirms the values above          |
| Script or documentation wording outside trigger paths          | ARC-0 only when the evaluator confirms the values above          |
| Type-only change in contracts, including `specs/contracts`     | ARC-2; no fast path                                              |
| Engine, planner, state-store, or adapter change                | ARC-2, even without a wire change                                |
| Change under `security/` or `docs/security/`                   | ARC-3; no fast path                                              |
| Mixed diff containing a governed path                          | Follow the highest effective level and all returned requirements |

For any other result, follow [ARC Artifacts When Required](#arc-artifacts-when-required).
Missing or failed evaluation is not ARC-0.

## ARC Artifacts When Required

`.arc-policy.yaml` owns trigger paths, minimum levels, artifact directories, and
required evidence frontmatter. `tools/ci/arc-check.mjs` evaluates the complete
diff; `tools/ci/doc-check.mjs` checks routed evidence/risk obligations. Do not
maintain another trigger catalog or use a declared level to downgrade the result.

When required by that result:

1. Add or update evidence under `docs/evidence/ED-YYYYMMDD-<slug>.md` and risk
   under `docs/risk-register/`, using the governed format of existing artifacts.
2. Honor `rolloutNotes`, `compatMatrix`, and `requiredChecks` as well. ARC-3 is
   not satisfied by evidence/risk alone.
3. Run `pnpm docs:sync` when documentation paths are added, removed, or renamed;
   include generated changes and follow the governance refresh rule below.
4. Commit through the helper with hooks enabled, run `pnpm verify:prepush`, and
   satisfy the required PR gates, including `ARC docs / evidence validate` for
   its routed scope. Do not disable or relax required checks.

A routed skip does not prove that required artifacts are present.

## No Debt And No Stub Policy

By default, every task is expected to close without creating new debt.

The agent MUST NOT create:

- stubs
- placeholders
- fake adapters
- fake success paths
- TODO/FIXME markers that hide unfinished work
- "temporary" bypasses without explicit user approval
- silent scope expansion with unrelated edits

If a real implementation cannot be completed without creating debt, the agent
MUST stop and report:

1. the root cause
1. why the work cannot be completed cleanly
1. the standards-compliant options
1. the exact debt that would be introduced

The agent MUST wait for explicit approval before introducing that debt.

## Required Evidence At Task Completion

The governing GitHub issue and final task report MUST make the completion
evidence explicit. A separate closeout file is required only when another
canonical policy for the affected artifact requires one.

Record all of the following:

1. Governing sources used
   - Which ADRs, docs, contracts, workflows, or config files governed the work.
1. Real work performed
   - Which files were actually changed and which systems were affected.
1. Validation evidence
   - Exact commands or CI checks run.
   - Whether they passed or failed.
1. No-debt evidence
   - No new debt entry created unless explicitly approved.
   - No rules disabled or relaxed.
   - No hooks bypassed.
   - No skipped checks hidden from the user.
1. No-stub evidence
   - No added stub, placeholder, fake implementation, or unfinished branch.

If any item above is not true, the agent MUST say so explicitly and MUST NOT
frame the task as cleanly complete.

## Definition Of Acceptable Completion

A task is only complete when all of the following are true:

- the governing sources were identified first
- the implementation matches those sources
- the affected validations were actually run
- no hidden debt or stub was introduced
- the final report includes concrete evidence, not reassurance

## PR Rules

PR title must follow Conventional Commits — same format as commits:

```
<type>(<scope>): <Subject starting with uppercase>
```

PR body must be at least 50 characters or CI will reject it.

**Before running `gh pr create`, always validate the title locally:**

```bash
pnpm pr:validate-title "<title>"
```

This runs the same canonical validator used by the CI title check. A failed
validation here means a failed CI check — fix the title before creating the PR.

**PR creation sequence** (set the branch destination as described in the
preflight guide before the first push):

```bash
git add <intended files>
pnpm commit <type> <scope> "<Subject>"
pnpm verify:prepush -- --base <develop-or-main>
pnpm pr:validate-title "<title>"
gh pr create --base <develop-or-main> --title "<title>" --body "..."
```

Use `gh pr create` with an explicit `--body`. Never open a PR with an empty or one-line description.

## Generated Docs Rule

Whenever source files are added or removed from any workspace, refresh the
DB-free local code-state inventory with:

```bash
pnpm docs:status:generate --code-state-only
```

Repository Map is an untracked, DB-backed publication artifact. Do not generate
or commit a tracked copy. When an operator explicitly requests a documentation
publication, run:

```bash
pnpm docs:publish
```

The code-state command is deliberately DB-free. The publication command queries
the existing Planning DB authority, invokes the declared generators, and
assembles the disposable Zensical input. It does not import or rebuild the
database. `docs:serve` and `docs:build` do not generate it.

Whenever any file under `docs/` is added, removed, or renamed, the documentation index files go stale and CI fails. Always run:

```bash
pnpm docs:sync
```

and commit the result before pushing. This updates all `docs/*/index.md` files and the governed docs navigation surfaces. This is **not** automatic — it does not run on pre-commit. The agent is responsible for running it manually whenever docs structure changes.

## Governance Refresh Rule

When a task changes docs/planning/governance source surfaces, governance
workflow documentation, governance generator/check scripts, package scripts, or
adds/removes files that affect `system-governance-*` indexes, the agent MUST
run:

```bash
pnpm governance:refresh
```

Run it near final closeout, after the content/code slice is materially done and
before `pnpm ci:docs` or `pnpm verify:prepush`. The command owns the final
quadrature for docs indexes, docs manifests, `system-governance-*` indexes,
fingerprints, coverage, and remediation outputs derived from the current Git
inventory. It may record its bounded execution audit in Planning DB, but it
MUST NOT import, rebuild, or replace Planning DB projections.

`pnpm governance:refresh` is not a replacement for `pnpm verify:prepush`; it is
the canonical refresh sequence that makes the later gates meaningful.

## Planning State Rule

MVP task creation, assignment, priority, status, blockers, acceptance, and
closure live in GitHub Issues. Pull requests carry implementation review and
merge state.

Planning DB remains canonical for architecture components, capabilities,
relations, ownership, command/query rails, feature mechanization, and governed
evidence. Do not create local task rows, `agent-lane-*` files, workboards,
open-task routes, or DB-to-GitHub task projections.

Git remains canonical for the physical repository inventory: tracked paths,
contents, hashes, symbols, documentation structure, and Git-derived local
indexes. Routine docs sync, governance refresh, closeout, and validation MUST
NOT rebuild Planning DB from that inventory. Explicit imports are reserved for
bootstrap or recovery workflows that declare that intent.

See `docs/planning/state/github-mvp-issue-workflow.md` for the delivery flow.

## Canonical Governance Entry Point

The mandatory first document is:

- `docs/planning/status/governance-document-rule-inventory.md`

That inventory is the entry point for the current governance map of this
repository.
