---
title: SQL worksheet conversion diagnostics
status: Accepted
date: 2026-12-11
owners:
  - API
  - Web
  - Contracts
planning_type: evidence
arc_level: ARC-2
breaking: true
code_refs:
  - packages/@dvt/contracts/src/contracts/sql-workspace/SqlWorksheet.v1.ts
  - apps/api/src/infrastructure/sqlWorksheet/PostgresWorkspaceSqlExecutor.ts
  - apps/web/src/app/views/sql/SqlWorksheetResults.tsx
evidence:
  tests:
    - pnpm --filter @dvt/contracts test
    - pnpm --dir apps/api test:integration:ci postgresSqlWorksheet.test.ts
    - pnpm --dir apps/web test:presentation:run SqlWorksheetResults.test.tsx
    - pnpm verify:prepush -- --base develop
---

# SQL worksheet conversion diagnostics

The reported JOIN projected a conversion from a text client identifier to an
integer. PostgreSQL rejected the conversion with `22P02`. The SQL worksheet
recorded a generic failure whose English text was shown in the Spanish UI.
[Issue #4200](https://github.com/dunay2/dvt/issues/4200).

`ExecuteWorkspaceSql` retains the typed conversion failure in its existing
terminal execution and history record. The adapter returns controlled text.
The worksheet and Canvas console resolve localized messages from the contract
code. The query and its execution semantics are preserved.

The PostgreSQL integration test verifies the terminal failure and reads it back
from the history repository. Browser presentation tests cover the localized
conversion error and existing generic failures. Current readers continue to
accept previously recorded outcomes. Deploy the API and Web together because
older strict clients cannot decode the new failure code.

See the [rollout risk](../risk-register/sql-worksheet-conversions-20261211.md).
