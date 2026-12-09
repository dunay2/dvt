---
title: PostgreSQL type fidelity for current Canvas Models
status: pending
date: 2026-12-07
owners:
  - PostgreSQL Projection
  - Canvas Model Authoring
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/postgres-projection/src/postgresTypeDeclaration.ts
  - packages/@dvt/postgres-projection/src/postgresOutputType.ts
  - apps/api/src/infrastructure/postgres/postgresFieldTypeNames.ts
  - apps/api/src/application/services/dbtModelPublicationFields.ts
evidence:
  tests:
    - pnpm --filter @dvt/postgres-projection test
    - pnpm --dir apps/api exec vitest run --config vitest.integration.config.ts test/integration/sqlReadProof
    - pnpm --filter @dvt/adapter-postgres test -- PostgresDvtStableTablePublisher.integration
---

# PostgreSQL type fidelity for current Canvas Models

[#4039](https://github.com/dunay2/dvt/issues/4039) uses ADR-0064 and Planning
DB design `GH-4039-CURRENT-TYPE-FIDELITY`. The physical catalog and the
result descriptor of a compiled dbt model provide two ways to obtain the
PostgreSQL declaration. The latter is necessary for computed expressions.
Both paths use the same Substrait mapping. SQL is projected from the plan.

PostgreSQL documents type names and modifiers in its [type reference](https://www.postgresql.org/docs/16/datatype.html)
and [format_type reference](https://www.postgresql.org/docs/16/functions-info.html#FUNCTIONS-INFO-CATALOG-TABLE).
The [dbt model contract](https://docs.getdbt.com/reference/resource-configs/contract#size-precision-and-scale)
checks platform types but does not check size, precision or scale. DVT reads
those properties from PostgreSQL. The [pinned Substrait Type](https://github.com/substrait-io/substrait/blob/v0.101.0/proto/substrait/type.proto)
defines the stored semantic representation.

| PostgreSQL input                       | Substrait representation                         | Executable boundary                                                                                                                       |
| -------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| smallint, integer, bigint              | i16, i32, i64                                    | Signed widths survive projection and publication.                                                                                         |
| real, double precision                 | fp32, fp64                                       | Preserve the floating-point width.                                                                                                        |
| numeric(p,s)                           | decimal(p,s)                                     | Bound p to 1–38 and s to 0–p. Compare and order exact decimals. Use an explicit decimal CAST when comparing different precision or scale. |
| date                                   | date                                             | Order by the calendar date and return a date cell in the preview.                                                                         |
| timestamp(p) with or without time zone | precisionTimestampTz(p) or precisionTimestamp(p) | Keep the zone distinction and up to six fractional digits, including in preview values.                                                   |
| character(n), varchar(n)               | fixedChar(n), varchar(n)                         | Preserve length through publication.                                                                                                      |
| text, varchar without a bound          | string                                           | Publish as text.                                                                                                                          |
| boolean, uuid, bytea                   | bool, uuid, binary                               | Preserve their types through projection.                                                                                                  |
| unbounded numeric, jsonb, integer[]    | outside this scalar profile                      | Reject use as a typed operand. No implicit cast or precision guessed from rows.                                                           |

The matrix is a description of executable behavior. The type mapping,
capability catalog and output contract in code govern admission. Negative
tests distinguish conflicting dbt declarations and native descriptors from
recognized types that fall outside the supported scalar profile.

The native `modelSqlTypeFidelity.test.ts` creates a Source in PostgreSQL,
uses its catalog metadata to compile an ordered SELECT, persists the current
Model, reopens it and recompiles its inspector SQL. PostgreSQL compares
results and order. The preview assertions check NULL placement, fractional
seconds, calendar dates and decimal extremes. The independent
`modelSqlPublicationTypes.test.ts` reads back CTAS types from pg_attribute
and compares both directions with EXCEPT ALL, including duplicates and NULLs.
Its parameterized query also checks filtering, equality and descending
NULLS LAST ordering on all sixteen native columns. A separate SQL round-trip
checks the explicit decimal CAST against PostgreSQL.
Model filters preserve an integer constant as Substrait `i32` and an ISO
calendar-date constant as a Substrait `date` measured in days from 1970-01-01.
The native SQL proof checks both predicates through source compilation, SQL
projection and recompilation of the editable query. Date text that depends on
the session's DateStyle or the current day has no portable literal value.

The integer JOIN in `modelSqlSource.test.ts` compares the original and
regenerated queries using two nullable `customer_id` columns. The inputs
contain both signed int4 limits and duplicate keys on both sides. Each query
returns the same six rows. PostgreSQL reports OID 23 for the result key.
For [#4022](https://github.com/dunay2/dvt/issues/4022), a proposed JOIN key
must identify one compatible pair at the best name or alias match. When two
pairs tie, the user selects the fields explicitly. Reopening the model must
restore the selected field identities, even when both alternatives have the
same PostgreSQL type.
The Chrome tests in `canvas-integer-join.cy.ts` and `canvas-date-ordering.cy.ts`
exercise configuring, saving and reopening these operations in a current
Model, with a controlled API. On the local development application, the SQL
editor and the saved Model preview returned the same five ordered rows from
`raw.demo_sales_lines`. The conversion dialog displayed `date`, `integer`
and `numeric(10,2)` for the selected columns.

CTAS columns are physically nullable. The Substrait Read retains the input's
declared nullability. See the [execution risk](../risk-register/postgres-model-type-fidelity-20261207.md).

Canvas JOIN pairing, SQL source predicates, and scalar lowering consult the
same supported-profile catalog. The catalog negative control removes equality
from the test catalog and checks that all three paths reject it. The model SQL
proof covers the signed int4 minimum and verifies that the ordered comparison
detects two timestamps separated by one microsecond in reverse order.

The current Run workload carries native column types derived from each bound
physical Read. The PostgreSQL publisher locks the relations in a fixed order
and checks all listed columns in one catalogue query before evaluating casts
in the same transaction. The publication proof uses two sources with a
same-named column and different types. Widening one column from varchar(2) to
text preserves the previous destination rows. A type change in a column
outside the Read does not invalidate publication.

The three remaining authority boundaries use the existing rails:

| Rail                      | Authority and expected negative evidence                                                                                                                                                                                                                              |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AnalyzeSelectedDbtModel` | Return the authorized effective field types with the existing selected-model revision receipt. The Canvas composition gesture reads this receipt before creating a typed Read. A changed scope, changed revision or conflicting current descriptor rejects admission. |
| `ConfigureCanvasDvtNode`  | The automatic pair, manual pair and staged JOIN diagnostic consult the same equality admission. Removing equality while retaining the PostgreSQL types cannot produce a selectable comparison.                                                                        |
| `StartRun`                | Evidence about physical Reads is a required part of the current run projection. An empty list means the plan has no physical Reads. A missing list is rejected before publication.                                                                                    |

File declarations retain the author-applied field identities. The selected-model
receipt carries the effective PostgreSQL types observed for those fields. A
linked placement uses the observation for its semantic Read and the server
revalidates it against the current authorized producer when resolving execution.

Canvas, worksheet conversion and runtime resolution compare the complete,
ordered dbt field declaration by name and declared type. Adding, removing,
reordering or retyping a declared field invalidates an existing reference.
Assigned relation and field IDs belong to the placement. PostgreSQL may return
the compiled SELECT columns in a different order: the producer selects them by
name and emits the declared order with the placement's IDs.

Both authoring gestures use the selected-model query at the point where they
admit a dependency. Dropping a file Model onto the general Canvas continues to
create a placement that can be inspected without compiling it. Connecting that
placement and adding it in the Model editor obtain the output descriptor through
`AnalyzeSelectedDbtModel`. The admitted definition and its dependency are applied
in the same local transaction. Reconnecting and mapping a field also verify
the current authorization and output against any saved observation. Missing or
changed output evidence, revoked editing permissions, or a stale draft rejects
the whole command.

The selected-model query is governed by
`R1-1H-DBT-ANALYSIS-IDENTITY-HARDCUT-20260822`, and the existing file-only
composition boundary by `GH-3951-DBT-FILE-ONLY-COMPOSITION-DISCOVERY`. The
project Canvas extension `GH-4039-PROJECT-CANVAS-DBT-OUTPUT` binds the same
receipt to the existing definition.

A worksheet can also admit a dependency on a file Model already placed on
the Canvas. Before the fix, the worksheet resolved a PostgreSQL `text`
field and then reused the original placement with no observed output.
The worksheet regression checks that converting the query into a Model
persists the authorized descriptor and preserves the existing field IDs.
The mixed JOIN browser proof uses a dbt Model compiled against a real
seeded relation and a separate physical Source.

```mermaid
flowchart LR
  Editor[Add input in Model editor] --> Observe[Observe authorized dbt output]
  Edge[Connect in project Canvas] --> Observe
  Worksheet[Convert SQL worksheet to Model] --> Observe
  Observe --> Bind[Bind existing definition and field IDs]
  Bind --> Draft[Apply definition and dependency together]
```
