---
title: Explicit JOIN operand conversion
status: pending
date: 2026-12-03
owners:
  - Web
  - PostgreSQL Projection
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitSupportedCapabilities.v1.ts
  - packages/@dvt/postgres-projection/src/postgresScalarCast.ts
  - apps/web/src/app/views/canvas/canvasJoinPredicateFormula.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts test
    - pnpm exec vitest run packages/@dvt/postgres-projection/test/relationalScalarCast.test.ts
    - pnpm --filter @dvt/web exec vitest run src/app/views/canvas/DvtSubstraitJoinPredicateEditors.test.tsx src/app/views/canvas/CanvasRelationalTreeWorkbench.operation-join-config.test.tsx
    - pnpm --filter @dvt/web test:e2e:native --browser chrome --spec cypress/e2e/canvas/canvas-relational-workbench-pending-join.cy.ts
---

# Explicit JOIN operand conversion

[#4049](https://github.com/dunay2/dvt/issues/4049) is governed by ADR-0064,
`ConfigureCanvasDvtNode`, `SaveWorkspaceGraphDraft` and
`CompileCanvasModelSql`. The Planning DB design identity is
`GH-4049-EXPLICIT-JOIN-CAST`.

The inspector keeps field discovery independent of operator admission. An
explicitly chosen conversion becomes a Substrait Cast with a declared
throw-on-failure behaviour. SQL preview, executable SQL and predicate
recompilation use the same PostgreSQL type mapping. Stable fields and existing
predicates are retained when appending the comparison.

The proof covers text to integer, integer to text, source compilation,
lineage, and rejection of an unsupported target type or a mismatched failure
policy. The capability catalog proof restores the prior `decimal` and `CAST`
entries and verifies the unchanged fingerprint of the preceding catalog. The
Web proof exercises the existing JOIN editor, its width control,
the unapplied preview and the model's Apply boundary.

See the [cast execution risk](../risk-register/explicit-join-cast-20261203.md).
