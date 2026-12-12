---
title: SQL worksheet recovery for unresolved relations
status: Accepted
date: 2026-12-12
owners:
  - API
  - Web
  - Contracts
planning_type: evidence
arc_level: ARC-2
breaking: true
code_refs:
  - packages/@dvt/contracts/src/contracts/sql-workspace/SqlWorksheet.v1.ts
  - apps/api/src/application/services/postgresTransformSqlPolicy.ts
  - apps/api/src/infrastructure/sqlWorksheet/unresolvedWorksheetRelation.ts
  - apps/web/src/app/views/sql/sqlWorksheetRelationRecovery.ts
  - apps/web/cypress/e2e/sql/sql-worksheet.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts test
    - pnpm --filter dvt-api test:integration:ci test/integration/sqlWorksheet/postgresSqlWorksheet.test.ts
    - pnpm --filter dvt-api test:unit sqlWorksheet postgresTransformSqlPolicy worksheetCanvasModel createWorksheetDbtModel compileCanvasModelSql
    - pnpm --filter @dvt/web exec vitest run --maxWorkers=3 --config vitest.unit.config.ts src/app/views/sql
    - pnpm --filter @dvt/web exec vitest run --maxWorkers=3 --config vitest.presentation.config.ts src/app/views/sql
    - pnpm --filter @dvt/web run test:e2e:native --spec cypress/e2e/sql/sql-worksheet.cy.ts
    - pnpm verify:prepush -- --base develop
---

# SQL worksheet recovery for unresolved relations

In [#4273](https://github.com/dunay2/dvt/issues/4273) PostgreSQL returned
`42P01` for the unqualified FROM table. The same 18-column SELECT qualified
with `demo_sales_stage` returned 72 rows in the local read-only reproduction.
The [worksheet policy](../architecture/components/api/sql-worksheet-component.md#unresolved-postgresql-references)
keeps the query and its receipt separate. Only an explicit edit changes the
buffer. Each new execution remains a separate command.

The native API suite checks the original SQL, retained failure, exact offsets
after multibyte comments and escaped quotes, successful correction, missing
aliases, repeated tables and qualified names. The browser suite uses controlled
HTTP receipts and a real Monaco editor to check the correction, undo and the
number of requests. The client tests cover stale and cross-connection choices.

[#4274](https://github.com/dunay2/dvt/issues/4274) also verifies the shared
parser boundary. The original six COUNT cases have valid connected inputs
and produce bigint. The same CTE and UNION scopes with an unsupported aggregate
exercise independent worksheet routing and invalid model rejections.

The [reader rollout risk](../risk-register/sql-worksheet-relations-20261212.md)
applies to the closed failure enum.
