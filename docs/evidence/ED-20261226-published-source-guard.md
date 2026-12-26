---
title: PostgreSQL published source version guard
status: final
date: 2026-12-26
owners:
  - Adapters
  - Temporal
arc_level: ARC-2
breaking: true
code_refs:
  - packages/@dvt/adapter-postgres/src/PostgresDvtPublicationMetadata.ts
  - packages/@dvt/adapter-postgres/src/PostgresDvtPublicationSql.ts
  - packages/@dvt/adapter-postgres/src/PostgresDvtStableTablePublisher.ts
  - packages/@dvt/temporal-dvt-postgres-plugin/src/DvtPostgresStepActivity.ts
  - packages/@dvt/temporal-dvt-postgres-plugin/src/DvtPostgresPluginRunner.ts
evidence:
  tests:
    - pnpm --dir packages/@dvt/adapter-postgres exec vitest run test/PostgresDvtStableTablePublisher.integration.test.ts
    - pnpm --dir packages/@dvt/temporal-dvt-postgres-plugin exec vitest run --config vitest.config.ts
    - pnpm --dir apps/api exec vitest run --config vitest.integration.config.ts test/integration/sourceLivePreviewPostgres.proof.ts
    - pnpm --dir apps/temporal-worker exec vitest run test/host/dvtPostgres.service.integration.test.ts
---

# PostgreSQL published source version guard

[Decision for #4357](https://github.com/dunay2/dvt/issues/4357#issuecomment-8095122565)
and [operational workload contract](../contracts/planner/dvt-operational-workload-v1.md).
The activity checks the exact set of declared dependencies against the
physical inputs and the verified publication set. The publication port
requires the expected managed inputs, including an explicit empty list for
independent publications.

## Verification

- PostgreSQL tests publish two inputs and read back six rows. A missing input
  fails before creating a table. Superseding one source rejects the next
  attempt and the existing total retains the original six rows.
- A separate writer holds a table lock. The test observes the waiting reader
  in `pg_locks` and commits the new marker and rows together. The publisher
  detects the mismatch after waiting, before creating the destination.
- The plugin tests reject unmatched and duplicate dependencies. The source
  preview proof uses the disposable database lease. The worker service test
  exercises the independent path with a real Temporal workflow.
- The protected API still rejects dependent plans. The next acceptance step
  must bind the graph edges and all inputs to the same reviewed plan.

[Deployment and risk](../risk-register/published-source-guard-20261226.md).
