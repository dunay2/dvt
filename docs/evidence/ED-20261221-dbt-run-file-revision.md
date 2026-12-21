---
title: Retained dbt project revision in Run history
status: draft
date: 2026-12-21
owners:
  - API
  - Web
  - '@dvt/contracts'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/RunPlanProvenance.v1.ts
  - packages/@dvt/contracts/test/run-plan-provenance.contract.test.ts
  - packages/@dvt/contracts/src/index.ts
  - apps/api/src/application/services/runReadEvidenceModel.ts
  - apps/api/src/application/ports/runtime.ts
  - apps/api/src/application/services/runModelSelection.ts
  - apps/api/test/application/services/runModelSelection.test.ts
  - apps/api/src/application/services/runPlanProvenance.ts
  - apps/api/src/application/services/runDiagnostics.ts
  - apps/web/src/app/services/runs/runsApiSnapshotMapper.provenance.test.ts
  - apps/api/src/application/services/runEvidenceFields.ts
  - apps/web/src/app/services/runs/runsApiSnapshotMapper.ts
  - apps/web/src/app/services/runs/runsApiDecoders.ts
  - apps/web/src/app/ports/runs.ts
  - apps/web/src/app/views/runs/RunProvenancePanels.tsx
  - apps/web/src/app/views/runs/RunStates.snapshotEvidence.test.tsx
  - apps/web/src/app/views/runs/runStatesCopy.ts
  - apps/web/cypress/e2e/dbt/dbt-model-sql-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts build
    - pnpm --filter @dvt/contracts typecheck
    - pnpm --filter @dvt/contracts exec vitest run
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter dvt-api test:unit test/application/services/runModelSelection.test.ts test/application/services/getRunStatusUseCase test/entrypoints/http/getRunRoute.test.ts test/application/services/dbtPlanExecutionBinding.test.ts test/application/services/dbtPreviewParameterAdmission.test.ts test/application/services/listRunsUseCase
    - pnpm --filter dvt-api typecheck
    - pnpm --filter dvt-api lint
    - pnpm --filter @dvt/web test:unit:run src/app/services/runs src/app/views/runs src/app/queries/run
    - pnpm --filter @dvt/web test:presentation:run src/app/views/runs src/app/views/RunDetails src/app/views/Runs src/app/views/code/CodeModel
    - pnpm --filter @dvt/web typecheck
    - pnpm --filter @dvt/web lint
    - pnpm --filter @dvt/web test:architecture:run
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/dbt-model-sql-live.cy.ts
---

# Retained dbt project revision in Run history

## Ownership and change

[Lesson 13](https://github.com/dunay2/dvt/issues/4314#issuecomment-7900825005)
uses GetRunSnapshot, GetRunStatus and GetPlanRecord. Read the stored
declaration once for model navigation and public provenance. Private
variables are valid only in storage. The response exposes the file set
fingerprint separately from the canonical plan fingerprint. Legacy Git
records retain their available references. Missing or corrupt optional
evidence does not hide the rest of the snapshot.

## Native exercise

Chrome opened a saved dbt model over the isolated PostgreSQL target.
Six previews included three inspections. The first accepted start lost
its response in transit. Replay returned the original Run. Four start
requests produced three distinct Runs and six dbt step receipts.

| Run                                        | Expected observation                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| `run_01a296c8-6f59-70b7-b32f-350bd6b666ca` | Recovered once, three rows with the fee                                |
| `run_01a296c9-a123-74e9-b2ab-48a0c2ccc692` | Same file set with different parameters, three rows without the fee    |
| `run_01a296ca-e63c-722a-aa3a-6bffbbc965d8` | Deliberate cast failure in the changed model, previous table preserved |

Nine SQL probes checked publication. Each Run displayed the exact digest
from its own accepted preview and included the correct model identity.
After restoring the file, the Spanish detail page retained the failed
revision from the English session. The first test run failed because
the assertion expected English on reload. The bilingual rerun passed
in 4 minutes 38 seconds with zero skips.

## Checks and boundaries

Passed 1,200 contract tests, 66 API tests, 146 web unit tests, 153
presentation tests and 1,393 architecture tests. Schema and contract
validators each passed 25 checks. Five golden paths passed. The existing
exclusion for [#10](https://github.com/dunay2/dvt/issues/10) remains.

A content fingerprint identifies the admitted project files. It cannot
establish a Git commit or an external orchestrator's run identity. No
external provider is certified by this exercise.
