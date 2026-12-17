---
title: Logical dbt bindings in Canvas and SQL
status: draft
date: 2026-12-14
owners:
  - '@dvt/contracts'
  - dbt Project Analysis
  - Canvas Model Authoring
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/DbtProjectGraphProjection.v1.ts
  - apps/api/src/application/services/worksheetDbtSql.ts
  - apps/web/src/app/views/canvas/dbtSourceYaml.ts
  - apps/web/src/app/views/sql/SqlWorksheetDbtReferences.tsx
evidence:
  tests:
    - apps/api/test/application/services/createWorksheetDbtModel.test.ts
    - apps/api/test/entrypoints/http/dbtProjectGraphRoutes.test.ts
    - apps/web/src/app/views/canvas/canvasDbtWorkspaceArtifacts.test.ts
    - apps/web/src/app/views/sql/SqlWorksheetDbtReferences.test.tsx
    - packages/@dvt/contracts/test/dbt-project-file-projection.contract.test.ts
    - pnpm verify:prepush
---

# Logical dbt bindings in Canvas and SQL

[Issue #3117](https://github.com/dunay2/dvt/issues/3117) follows the
[dbt project analysis component](../architecture/components/api/dbt-project-analysis-component.md).
Canvas writes one source declaration per logical source, rejects colliding
table definitions and retains the logical reference when a physical name changes.
File-backed projects use the native manifest for the authorized revision. The
worksheet writes through the existing guarded model creation command.

## Reproduction with dbt Core 1.11.11

1. Generate three Canvas models from source `landing`, database `SLEEKMART_OMS`,
   schema `L1_LANDING`. Map `cust`, `ordr` and `ordr_itms` to `customers`,
   `orders` and `orderitems`. Give each model its own `_physical` alias.
2. Run `dbt parse --no-partial-parse` with the PostgreSQL adapter. Read the
   manifest through the project projection and prepare this worksheet model
   against that catalog.

   ```sql
   SELECT os.storeid, sum(f.revenue) AS actualsales, sum(t.salestarget) AS targetsales
   FROM {{ ref('orders_stg') }} os
   JOIN {{ ref('orders_fact') }} f ON os.orderid = f.orderid
   JOIN {{ ref('salestargets') }} t ON t.storeid = os.storeid
   GROUP BY 1
   ```

3. Save as `models/storeperformance.sql`, parse again and project into Canvas.
   The graph contained seven resources and six dependencies, including three
   incoming edges for the new model. The projected source retained its database,
   schema and identifier. The model retained its alias.
4. Run `dbt compile --no-populate-cache --no-introspect`. The staging SQL
   referenced `"SLEEKMART_OMS"."L1_LANDING"."customers"`. The final query
   referenced all three physical aliases and retained both joins and grouping.
   This step checks compilation without reading warehouse data.
5. In a separate disposable PostgreSQL 16 database, load two stores, three orders
   and two targets. Run `dbt run --no-partial-parse` with dbt-postgres 1.10.0.
   The four views built successfully. Change only `identifier: customers` to
   `identifier: customers_next` in the YAML. The replacement table links store
   1 to order 13 instead of order 11. Run the same command and query
   `analytics.storeperformance` again. All four views rebuilt and the SHA-256
   digests of all four SQL files stayed identical.

| Store | Sales before | Sales after | Target in both runs |
| ----- | ------------ | ----------- | ------------------- |
| 1     | 120          | 180         | 140                 |
| 2     | 90           | 90          | 100                 |

The database and test project were isolated from the user's warehouse. This proof
covers generation, native analysis, projection and execution. The user interface
is covered separately by component tests.

## Negative evidence and compatibility

The tests cover unknown, ambiguous, quoted, commented, dynamic and self references,
multiple statements, stale catalogs and foreign ownership. A refused write leaves
the destination absent. The API tests cover the original response, governed source
identity and the opt-in relation bindings response. See the
[compatibility risk](../risk-register/dbt-logical-bindings-20261214.md).
