---
title: Publish a saved native model to a dbt project
status: draft
date: 2026-12-21
owners:
  - API
  - Web
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/dbt-project/GraphDbtWorkspaceArtifactPublication.v1.ts
  - apps/api/src/application/services/graphDbtWorkspaceArtifactPublication/PublishGraphDbtWorkspaceArtifactsCommand.ts
  - apps/api/src/application/services/graphDbtWorkspaceArtifactPublication/nativeDbtSourceCatalog.ts
  - apps/api/src/application/services/graphDbtWorkspaceArtifactPublication/nativeDbtSourceBinding.ts
  - apps/api/src/application/services/graphDbtWorkspaceArtifactPublication/nativeDbtPublication.ts
  - apps/api/src/application/services/graphDbtWorkspaceArtifactPublication/nativeDbtModelArtifacts.ts
  - apps/api/src/application/services/graphDbtWorkspaceArtifactPublication/nativeDbtSourceReferences.ts
  - apps/api/src/entrypoints/http/graphDbtWorkspaceArtifactPublicationRoutes.ts
  - apps/web/src/app/services/dbtProject/graphDbtWorkspaceArtifactPublication.api.ts
  - apps/web/src/app/views/canvas/CanvasDbtPublication.tsx
  - apps/web/src/app/views/canvas/useCanvasDbtPublication.ts
  - apps/web/cypress/e2e/dbt/native-model-publication-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/web test:architecture:run
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter dvt-api test:unit test/application/services/graphDbtWorkspaceArtifactPublication test/application/services/projectCanvasTransformSqlQuery.test.ts test/entrypoints/http/graphDbtWorkspaceArtifactPublicationRoutes.test.ts test/entrypoints/http/canvasTransformSqlRoutes.test.ts test/application/services/canvasAuthoringAuthorityPolicy.test.ts test/entrypoints/http/dbtProjectFileRouteAuthorization.test.ts test/application/services/warehouseSourceYaml.test.ts test/application/services/proposeWorksheetCanvasModel.test.ts
    - pnpm --filter @dvt/web test:unit:run src/app/services/dbtProject/graphDbtWorkspaceArtifactPublication.api.test.ts src/app/views/canvas/canvasPlanAction.graphDraftSqlAuthority.test.ts src/app/views/canvas/dbtGraphWorkspaceArtifactPublisher.test.ts src/app/views/canvas/canvasDbtWorkspaceArtifacts.test.ts src/app/views/canvas/dbtGraphModelSqlPublicationPolicy.test.ts
    - pnpm --filter @dvt/web test:presentation:run src/app/views/canvas/CanvasDbtPublication.test.tsx src/app/views/canvas/CanvasModelSqlOutput.test.tsx src/app/views/canvas/DvtTransformOutputView.test.tsx src/app/views/canvas/useCanvasExecutionActions.dbtDraftFlush.test.tsx
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/native-model-publication-live.cy.ts
---

# Reproducing a native model in dbt

The [decision for #3747](https://github.com/dunay2/dvt/issues/3747#issuecomment-7914200605)
follows ADR-0060 and ADR-0064. It extends the existing
`GenerateDbtWorkspaceArtifacts` command with a strict alternative input.
A user can select the complete model in the SQL inspector and name its
dbt output. The API reads the authorized saved model again, validates
the plan, executable SQL and provenance against the selection and
renders the PostgreSQL tree. The original graph retains edit authority.

## Negative cases

Before the change 14 new contract cases failed and the six existing
publication cases passed. The native POST also returned 400 before the
permission check. Coverage includes an obsolete plan, missing grants,
different project scope, an unauthorized relation, a template delimiter,
a duplicate model name, conflicting aliases, a conflicting configuration,
manual file edits and the loss of either member of a generated pair.
Publishing a second model reuses the project root and preserves the first.

## Shared CTE regression

[Review #4469](https://github.com/dunay2/dvt/pull/4469#discussion_r5002902171)
identified a valid saved model that returned `projection_unsupported`.
The original SQL was equivalent to the following query.

```sql
WITH c AS (SELECT order_id FROM orders)
SELECT a.order_id FROM c a CROSS JOIN c b
```

The regression first failed with 26 tests passing. All 27 passed after
using the existing PostgreSQL lexical CTE resolver. The SQL has one
`source()` inside the definition and two references to the CTE.
A generated-looking name without a visible declaration is still refused.

A separate integration check created a disposable PostgreSQL database,
compiled the query through Substrait, generated the three project files
with `nativeDbtModelArtifacts` and ran `dbt build` with dbt Core 1.12.8.
The input `public.orders` used bigint order IDs 7, 7, 8 and 2147483648.
The original, the projection and `analytics.cte_orders` each returned
16 rows after sorting by the output, including eight 7s. Column name,
PostgreSQL bigint type and type modifier agreed. The check released the
database in its cleanup step.

## Project and browser evidence

The original artifact-list contract remains independently validated.

A first live attempt found an existing source file in the project Git
inventory. The final acceptance uses the imported source aliases. The
source file participates in the compare-and-set conditions and its bytes
stay unchanged. The command writes only the project configuration,
the marked SQL and its adjacent model schema. A separate commit remains
a deliberate user action.

## PostgreSQL and dbt Core

The native Chrome test imports two tables into a fresh Flow, creates and
saves an integer JOIN, samples the typed rows and publishes the executable
model. It reloads, checks the draft revision, reads all four files and
checks the project Git inventory. The test copies those exact bytes to a
separate test project and explicitly imports it as a file-owned project.
It starts `dbt build` through the protected preview and verifies the step
receipt and all six rows through the SQL API.

Run `run_01a298fc-7778-7386-bda1-784963323830` completed with the two
pairs of duplicate rows, nulls, signed key limits, decimal values at the
`numeric(10,2)` boundaries and timestamps with microseconds. The
[direct publication test](../../apps/web/cypress/e2e/canvas/canvas-postgres-typed-join-live.cy.ts)
shares this fixture and checks the physical result types.
An unbounded numeric remains outside the declared PostgreSQL profile.
The pre-existing golden case awaiting [#10](https://github.com/dunay2/dvt/issues/10)
remained skipped. The other five cases passed.
