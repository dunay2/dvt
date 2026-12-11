---
title: Substrait 0.110.0 exact profile upgrade
status: Accepted
date: 2026-12-11
owners:
  - '@dvt/contracts'
  - '@dvt/substrait-analysis'
  - '@dvt/postgres-projection'
planning_type: evidence
arc_level: ARC-2
breaking: true
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitProfile.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitRelationCommon.v1.ts
  - packages/@dvt/substrait-analysis/src/relationStructure.ts
  - packages/@dvt/postgres-projection/src/sqlSource/context.ts
evidence:
  tests:
    - pnpm --filter '@dvt/contracts' test
    - pnpm --filter '@dvt/substrait-analysis' test
    - pnpm --filter '@dvt/postgres-projection' test
    - pnpm --filter dvt-api test:integration:ci modelSqlSource.test.ts
    - pnpm traceability:adr0
    - pnpm verify:prepush
---

# Substrait 0.110.0 exact profile upgrade

[Issue #2643](https://github.com/dunay2/dvt/issues/2643) applies ADR-0064 to the
profile behind `CompileCanvasModelSql` and its Canvas and PostgreSQL consumers.

| Coordinate                                | Previous                                   | Current                                    |
| ----------------------------------------- | ------------------------------------------ | ------------------------------------------ |
| Specification                             | `0.101.0`                                  | `0.110.0`                                  |
| Source commit                             | `2653e55516c8c07529cde9bc81c64e4ae3537515` | `b1fb698a3e4e7fd612918c75587e496ea1164e4c` |
| Buf generated TypeScript                  | `2.14.0-20260816025439-ce0808dab3ac.1`     | `2.14.0-20261206094638-42414c8b5ad3.1`     |
| Protobuf JavaScript runtime and generator | `2.14.0`                                   | `2.14.0`                                   |

The [upstream comparison](https://github.com/substrait-io/substrait/compare/v0.101.0...v0.110.0)
adds expression offsets to window frame bounds and adds detached relation
references. It also removes a dated timestamp subtraction overload, changes
decimal AVG nullability and updates calendar rounding arguments. This profile
change retains the admitted function and type catalog. PostgreSQL renderer
and Canvas producers use the same Plan version.

The shared relation reader uses the `common` metadata from the concrete
Substrait relation. Its ADR-0064 header lets `pnpm traceability:adr0` verify
the link to the profile decision before promotion.

The binary fixture verification decodes and re-encodes with the new generated
types. Restoring the previous version and the previous default window encoding
yields the original byte sequence. Fixture digests and sidecar references are
regenerated for the new version. Documents persisted with the older profile
receive the existing profile mismatch. Detached relation ordinals fail the
current logical profile.

```mermaid
flowchart LR
    SQL["PostgreSQL SQL or Canvas"] --> Plan["Substrait 0.110.0 with stable identities"]
    Plan --> Check["Exact profile and admitted relation checks"]
    Check --> Projection["PostgreSQL projection and native comparison"]
```

## Moving windows

[#4155](https://github.com/dunay2/dvt/issues/4155) extends the existing
`CompileCanvasModelSql` rail. The compiler resolves each SELECT's named windows
locally. An ordered `COUNT(*)` or decimal `SUM` with a literal `ROWS BETWEEN n
PRECEDING AND CURRENT ROW` frame carries positive offsets as `i64` Substrait
expressions and encodes a zero offset as `CurrentRow`. Positive literal offsets
also populate the exact legacy field required by the pinned specification.
`SUM(bigint)` uses the same canonical decimal conversion as grouped
SQL. The executable PostgreSQL projection reconstructs the frame from the plan.

```mermaid
flowchart LR
    Left["SELECT or CTE with its own window"] --> Frames["Typed Substrait ROWS frames"]
    Right["Independent UNION ALL branch"] --> Frames
    Frames --> Render["PostgreSQL projection and re-open"]
    Render --> Oracle["Compare rows, order and result types"]
```

The native proof covers partial frames, zero offsets, null operands, bigint
sums above int64, partition resets and independent named windows. Explicit
`RANGE`, `GROUPS`, exclusions, dynamic offsets and other frame shapes receive
the existing unsupported-SQL diagnostic. Ranking and LAG encode the PostgreSQL
default range explicitly, including the upper current-peer bound.
