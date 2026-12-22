---
title: PostgreSQL Model SQL Source
status: Review
owner: Adapters / Canvas Model Authoring
last_reviewed: 2026-12-22
planning_type: architecture
---

# PostgreSQL Model SQL Source

## Decision and authority

This is the design for [#3944](https://github.com/dunay2/dvt/issues/3944),
admitted as `GH-3944-MODEL-SQL-AUTHORING` and its wiring supplement in Planning DB.
The two queries now have actual implementation references and proof registrations
in Planning DB. Their implementation does not attest merge acceptance; the
governing issue and exact-candidate gates own that boundary.

Under ADR-0064, pinned Substrait and its identity sidecar remain the Model's
semantic authority. SQL is an editable source proposal. PostgreSQL AST nodes
are dialect syntax, not another relational IR. The existing Model draft is the
aggregate; an SQL buffer is local editor state, not another persisted aggregate.

```mermaid
flowchart LR
    Saved[Authorized Model draft and published inputs] --> Context[ProjectCanvasModelSqlContext]
    Context --> Buffer[Local SQL buffer]
    Buffer --> Compile[CompileCanvasModelSql]
    Compile --> Candidate[Pinned Substrait proposal]
    Candidate --> Preview[PreviewCanvasTransformRows]
    Preview --> Data[Existing bounded data drawer]
    Candidate --> Generate[Explicit Generate Model]
    Generate --> Apply[Existing Apply dependency policy and CAS]
    Apply --> Semantic[Existing semantic editor]
```

## Boundaries and reasons to change

| Owner                                    | Responsibility and physical family                                          | Reason to change                                        |
| ---------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------- |
| `SYS-ADAPTERS-POSTGRES-MODEL-SQL-SOURCE` | Pure AST-to-Substrait mapping in `postgres-projection/src/sqlSource`        | Admitted PostgreSQL source constructs change            |
| `SYS-API-CANVAS-MODEL-SQL-AUTHORING`     | Protected context and compilation query objects in API application services | Model SQL query admission or currentness policy changes |
| `SYS-WEB-CANVAS-MODEL-SQL-AUTHORING`     | Buffer, explicit actions and presentation in `views/canvas/model-sql`       | SQL authoring interaction changes                       |

`ProjectCanvasModelSqlContext` resolves a protected saved draft and its connected
Source and Model publications. The context query renders the editable SQL seed.
Compilation and row preview reuse the same protected input preparation and
revision check. For a saved Model, compilation can reproduce its editable seed
using the same current input publications.

An explicit scalar CAST in a predicate compiles to the canonical Substrait Cast
expression for admitted PostgreSQL conversions between text, integer and bigint,
and for explicit conversions between two fixed-precision decimal declarations.
For example, `CAST(cost AS numeric(12,2)) = price` makes the comparison type
explicit when cost is numeric(10,2) and price is numeric(12,2).
Predicate authoring and SQL source compilation share the provider conversion
matrix. The existing PostgreSQL expression lowering produces the SQL projection
from the Cast, with errors on invalid values as declared in the plan.
Explicit PostgreSQL bigint literals emitted as CAST expressions compile back
to the canonical i64 literal when their integer values fit its signed range.
[Typed numeric NULLs](https://github.com/dunay2/dvt/issues/4156#issuecomment-7911208860)
also round-trip. Check the nullable declaration and supported type variation
before emitting the physical cast. A saved integer or fixed-precision
decimal NULL must reopen with the declared type, including precision and
scale. Refuse unbounded numeric declarations, foreign type qualifiers and
unsupported casts. Use the PostgreSQL projection profile independently of
the formula editor's set of editable literal types.

`CompileCanvasModelSql` reauthorizes and resolves the expected context, parses one
SELECT with the existing PostgreSQL parser, and proposes a complete canonical
document or diagnostics. It neither saves a graph nor executes rows.

### Retain a proven Model SQL projection

[Reapplying Model SQL](https://github.com/dunay2/dvt/issues/4047#issuecomment-7894600608)
uses two bounded proofs inside the existing compile query.

```mermaid
flowchart LR
  Buffer[Editable SELECT] --> Context[Authorize revision and inputs]
  Context --> Parser[PostgreSQL parser]
  Parser --> Origin{Current editable projection}
  Origin -->|Same parsed structure| Retain[Reuse the complete document]
  Origin -->|Other SQL| Compile[Compile against the pinned profile]
  Compile --> Prove{Same plan, bindings and ordered direct outputs}
  Prove -->|Proven| Retain
  Prove -->|Different or uncertain| Propose[Existing proposal or diagnostics]
  Propose --> Apply[Explicit Apply and draft save]
  Retain --> Stable[Keep identities and card positions]
```

- A valid buffer may reproduce the authorized editable projection exactly or
  have the same PostgreSQL statement tree after dropping numeric source
  locations. Formatting, comments and redundant SQL parentheses alone need
  no graph mutations. All other syntax, including literals and casts, matters.
- For a different statement structure, compile against the same source
  occurrences. Retaining the document requires the pinned plan to match,
  including the predicate and order, with the same input bindings and
  unambiguous direct origins, names, types and ordinals for every output.
  Alias changes local to a query may pass this test. Projected names alone
  never establish output identity.

Both proofs require current read types and admitted bindings. Neither a sample
of matching rows nor a similar PostgreSQL plan proves model identity. A changed
input or an uncertain mapping takes the existing compilation path with its
usual diagnostics and input additions. A rejected compilation cannot restore
an outdated document. Only the explicit Apply path can change the graph.
The current layout owner continues to hold manual card positions.

`PreviewCanvasTransformRows` retains its strict saved-Model GET contract. Its
explicit SQL-draft POST variant recompiles the proposal against the protected
context, renders canonical SQL and uses the existing bounded read-only probe.
SQL never enters URLs. Execute calls neither Apply, save, Publisher nor Run.

The same editor accepts direct PostgreSQL SELECTs such as the expanded SQL
copied from a JOIN inspector ([#4042](https://github.com/dunay2/dvt/issues/4042)).
When a structurally admitted statement cannot compile as Model SQL and uses
no prepared logical relation name, the preview identifies it as eligible for
workspace SQL execution. The editor sends the original text to
`ExecuteWorkspaceSql` on the connection from the current Model context. That
command owns the independent execution permission, bounded read-only transaction
and history. It returns its own execution receipt to the Data panel.
Statements that name a prepared logical input retain Model input semantics.
Local WITH aliases are resolved in their PostgreSQL scope before comparing
relation names to the prepared inputs. Nonrecursive definitions can see earlier
siblings and recursive definitions can see every sibling. Nested aliases leave
the containing query's namespace intact.
Syntax, stale context, authorization, ambiguity and provider failures are
terminal for that attempt. Validate and Generate use only the Model compiler.

Generate uses the existing `onApplyNodeDraft` command, dependency rejection,
autosave and revision CAS. The compiler identifies which consumed fields need a
new binding on an explicitly selected input. An input without explicit selection
already admits its published fields. For new dbt bindings, Apply uses the same
authorized output observation as a Canvas field-binding gesture.

## Source and identity admission

SQL names refer to prepared Model inputs in the current protected context.
An unqualified logical identifier takes precedence. A physical Source can also
be addressed by a unique table name, schema and table, or its published catalog,
schema and table. PostgreSQL quoting and aliases apply. Qualified columns and
stars can use the relation path supplied in FROM when that relation has no alias.
When several prepared Read occurrences share a physical name, an explicit alias
can select a unique matching logical occurrence. Ambiguous references are rejected.
Either spelling preserves the published fields, Read occurrence, SourceRef,
producerRef and FieldId. Unknown, ambiguous, stale, unauthorized and
cross-connection inputs fail closed.

A single occurrence keeps its published name and accepts its saved SQL alias.
For repeated reads of the same publication, the alias must identify exactly
one prepared occurrence. The native round trip covers `clientes` and
`pedidos` referenced with the saved aliases `i0` and `i1`.

Context reads allocate no authoring identities. An explicit compilation proposal
reuses valid current occurrences and allocates opaque IDs for new occurrences
and operations. Output identity is retained only through a unique exact current
provenance mapping. Name, ordinal, SQL text and AST paths never mint identity.
The existing dependency policy rejects destructive output changes.

When two adjacent projections produced by the Model SQL compiler only select,
rename or reorder direct fields, the compiler composes their Substrait `emit`
mappings in the proposed document. SQL aliases and scopes are resolved before
composition. The surviving projection retains the outer names, order and direct
field provenance. JOIN, Filter, Sort and Fetch remain boundaries. Compilation
still counts each SQL SELECT against its complexity budget and independently
validates the resulting plan and sidecar. See [#4046](https://github.com/dunay2/dvt/issues/4046).

An empty or incomplete Model has an honest empty source state. Unknown published
types are not silently converted to strings. File producers remain external
publications with their existing file permission and compilation checks.

### Preview-only JOIN variant

[GH-4045](https://github.com/dunay2/dvt/issues/4045#issuecomment-7886829365)
needs two immutable plans for a measured Preview. The compiler has already
consumed any adjacent target projections. Recompiling the source cannot
recover a second plan. For a saved direct projection above a two-read
equijoin, the experiment composes the projected ordinals with the JOIN
emission on a private decoded copy. The predicate, read occurrences and
input fields stay fixed. A final sort may still wrap the same output. The
retained output relation keeps its anchor, field identities, names, order,
types and nullability, with direct lineage to the JOIN inputs. The pinned
codec and shared schema analysis independently validate the result.

Reject computed targets, other operators, unsupported metadata, external
producers, changed schemas and indistinguishable artifacts. The rule is
versioned separately from SQL presentation. It neither edits the applied
model nor changes compiler admission. The [Preview experiment contract](../../../contracts/data-access-modes.md#explicit-postgresql-preview-experiments)
owns authorization, comparison, measurement and recovery.

### Editing inspector SQL and diagnosing a failed preview

The [round-trip defect](https://github.com/dunay2/dvt/issues/4032) reproduced
two independent failures. The inspector displayed physical reads of
`raw.client` and `raw.orders` for the prepared dbt Models `clientes` and
`pedidos`. Pasting that text into the editor lost the Model boundary. After
using the logical names, compilation instead rejected `pedidos.amount` because
its published type was missing. The row-preview response hid both causes behind
the same message.

```mermaid
flowchart LR
    Models["Authorized Model publications and their schemas"] --> Context["Prepare Model SQL context"]
    Context --> Editable["Inspector and editor share SQL bound to these inputs"]
    Editable --> Compile["CompileCanvasModelSql"]
    Compile -->|Proposal| Rows["PreviewCanvasTransformRows"]
    Compile -->|Diagnostics| Editor["Editor diagnostic and source range"]
    Rows -->|Rows| Data["Data panel"]
    Rows -->|Compile rejection| Editor
```

Editable SQL must refer to the prepared occurrences. The inspector and editor
use the same input namespace for a given saved revision, including aliases,
JOIN conditions and filters. A dbt Model can filter or reshape its source,
so substituting a physical base table can change the rows. Physical references
remain valid for the uniquely bound Source described above. For a dbt output
declared as generic `numeric`, resolve precision and scale from the PostgreSQL
result descriptor of the authorized, compiled Model on its bound connection.
For example, `numeric(12,2)` yields the canonical decimal with precision 12
and scale 2. When the descriptor is unbounded, mismatched or unsupported,
referencing the field produces a diagnostic. Base table metadata and sample
values cannot establish the type of a computed output.

For newly created Models, Source catalog discovery obtains the declared type
from PostgreSQL with `pg_catalog.format_type(atttypid, atttypmod)`. A dbt
output uses the descriptor of its authorized compiled SELECT. Both enter
the same PostgreSQL-to-Substrait mapping. A bounded decimal keeps its precision
and scale. A timestamp keeps its resolution and whether it represents an instant
or a local time. Direct projection and ordering retain those types.
The [type fidelity matrix and native proofs](../../../evidence/ED-20261207-postgres-model-type-fidelity.md)
record the input, publication and preview boundaries for #4039.

Publishing a compiled dbt model requires a self-contained SELECT. The publisher
checks the parsed PostgreSQL tree for unbound positional parameters before
requesting a result descriptor or exposing the model as a preview input.
Dollar-number text in a literal, identifier or comment remains valid. The
preview transport binds its own row limit separately.

A saved consumer Read may recover a formerly unbound field as a published
decimal when the producer field identity is still the same. Explicitly
replacing a missing field requires an exact match to its retained type.
Other fields in that Read may still recover their own published decimals.

For a physical PostgreSQL Source, SQL authoring maps `integer` (`int4`) to
Substrait `i32` with the published nullability. It can project the field and
test it for NULL. The compiler can recover a previously unbound field of the
same authorized Read from that physical publication, including when compiling
the inspector SQL for a saved Model. A known type mismatch still rejects the
proposal, including for fields the query does not use. Validation and preview
leave the saved Read and its revision intact. See [#4037](https://github.com/dunay2/dvt/issues/4037).

The compile and preview adapters preserve the compiler's diagnostics across
HTTP. The editor identifies the cause, marks a reported source range and exposes
copyable technical details and the request identifier when available. Diagnostics
exclude credentials, connection secrets and raw driver errors. One editor alert
owns the explanation. The toolbar shows successful validation for an edited
buffer while retaining its discard action. The data panel marks any retained rows as previous
results. A rejected request leaves the SQL buffer available for correction.
When PostgreSQL rejects execution, the adapter retains the driver exception
as the private cause. The HTTP boundary logs the request ID, the failure reason
and the five-character SQLSTATE when PostgreSQL supplied one. The editor can
copy the same request ID and SQLSTATE for support.

The round-trip proof starts with the inspector and executes the editable SQL
against the same saved context. It checks the resulting rows and both filters
for the joined `clientes` and `pedidos` publications. Negative cases cover an
unknown physical input, a field without an admitted type, a stale context and
an execution error after successful compilation.

An edited projection can keep an opaque field from an admitted saved physical
Read when the current publication confirms the same field. Direct targets and
stars preserve its field lineage and native value. Predicate operands and sort
keys still require an admitted type, including sort aliases and ordinals.
A new Read does not acquire opaque-field admission.

## Initial source profile

Admit direct field projections, stars in publication order, explicit aliases,
INNER/LEFT/RIGHT/FULL/CROSS joins with explicit ON, Boolean comparison and NULL
predicates, uncorrelated subqueries, sorting and bounded nonnegative Fetch.
Qualification, duplicate names, self joins, outer-join nullability, output sort
aliases/ordinals and PostgreSQL default NULL ordering require explicit proof.

Set expressions compile from the PostgreSQL binary tree to the existing
Substrait `SetRel`. The admitted operators are UNION, INTERSECT and EXCEPT,
with their ALL and DISTINCT semantics. Both operands must have the same
number of columns and aligned canonical types. PostgreSQL implicit coercion
between operands is outside this profile. The output takes the first
operand's names and keeps provenance for both operands. Set-level ORDER BY
uses an output name or position, with Fetch applied after the set. Operand
parentheses, ordering and Fetch are preserved. See [#4154](https://github.com/dunay2/dvt/issues/4154).

Admitted `ROW_NUMBER`, `RANK`, `DENSE_RANK` and `LAG(field)` targets use standard
Substrait window identities with the PostgreSQL default frame. Their `OVER`
clauses bind direct input fields for partitioning and ordering before the
query's final sort or fetch. An ordered `COUNT(*)` or decimal `SUM` can use
`ROWS BETWEEN n PRECEDING AND CURRENT ROW` with a nonnegative `int4` constant,
or `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` for a cumulative frame.
The lower bound carries a typed Substrait offset expression or native
`Unbounded`; the upper bound remains `CurrentRow`. `SUM(bigint)` uses
the canonical decimal argument and result of grouped `SUM(bigint)`. Window
`SUM` also accepts an admitted scale-zero `decimal(38)` operand, such as a
grouped subtotal. Its executable result checks the canonical precision and
retains PostgreSQL's native `numeric` output descriptor. Inline and
named windows have the same canonical representation. Each SELECT owns its
window bindings, including inside a CTE and on each side of a set operation.
See [#4155](https://github.com/dunay2/dvt/issues/4155).

#### PostgreSQL numeric operations with a bounded result

```text
SQL AST -> window binding -> WindowFunction(value i64, type decimal<38,S>)
        -> typed profile -> round(avg(field) OVER frame, S) -> decimal38 check
        -> editable SQL -> original input type, order and frame
```

[Q08 and the measured upstream gap](https://github.com/dunay2/dvt/issues/4155#issuecomment-7907545827)
use the existing model compilation, projection and preview rails. A standard
integer average discards the fraction. A decimal average retains its input
scale. Increasing the input scale can change PostgreSQL rounding near the
bigint limits. Keep PostgreSQL's native intermediate inside a versioned
[Substrait simple extension](https://substrait.io/extensions/) in the same
capability catalogue. The extension URN is
`extension:io.github.dunay2.dvt:postgres_numeric_v1`. Support is specific to PostgreSQL.

`round_avg:i64_dec` takes the original bigint value and a required type
argument `decimal<38,S>`. It returns nullable `decimal<38,S>`, with S from
0 through 19 to accommodate the full bigint range. Only an explicit integer
scale on `ROUND(AVG(field) OVER window, S)` and the ordered ROWS frames above
qualify. AVG ignores nulls and returns null for an all-null frame. The type
argument contributes no field reference. Validate it against the result
before emitting SQL. Reject foreign signatures, modifiers, other input types,
bare averages and unsupported frames. This does not admit unconstrained
numeric fields or add a new operation to the editor palette.

#### PostgreSQL category shares

[Design and precision proof](https://github.com/dunay2/dvt/issues/4156#issuecomment-7908081710)
for the existing conversion, SQL projection and preview rails. A category
subtotal is a scale-zero decimal. A share must retain the user's zero guard
and PostgreSQL's native intermediate precision.

```text
Before   SUM over an unordered partition / NULLIF → unsupported target
After    typed subtotal → SUM OVER (...) → standard NULLIF(total, 0)
                   └─────────────────────→ ROUND(factor × subtotal / divisor, S)
                                          → editable SQL → same typed projection
```

SUM and COUNT(*) over an unordered partition span all rows. Use explicit
unbounded ROWS in both directions. An ordered default uses the peer-aware
RANGE through the current row. Reusing the cumulative ROWS frame for that
case would split ties. Keep rejecting frame exclusions, distance-based RANGE
and GROUPS. [Frame decision](https://github.com/dunay2/dvt/issues/4155#issuecomment-7908088192).

The standard comparison function `nullif:any1_any1` returns the nullable
first type. Promote the zero to the first operand's type only when exact.
For a share, require an explicit NULLIF with integer zero over the decimal
window SUM. A fixed-scale decimal literal (at most 38 digits) stores its
unscaled signed integer as 16 little-endian bytes. Preserve fractional
trailing zeros. No floating-point conversion takes place.

For `ROUND(factor * subtotal / NULLIF(total, 0), S)`, the pinned standard
decimal divide can round to six places before ROUND. A share of 1.0049999
would become 1.01 rather than 1.00. The existing PostgreSQL numeric extension
adds `round_scaled_ratio:dec_dec_dec_dec` with three value arguments and a
required `decimal<38,S>` type argument. Validate the literal, both
scale-zero decimal operands, their invocation identities and the nullable
result before lowering. S is a literal integer from 0 to 38. Keep the
product and quotient in PostgreSQL numeric until ROUND and reject precision
overflow at the result boundary. The scalar is private to the SQL compiler.
Its three value arguments supply lineage. Unsupported formulas retain their
SQL diagnostic. The same authorization and project scope apply on reopen.

#### Common table expressions

A nonrecursive CTE resolves in its declaration scope. A single use compiles
as an ordinary subquery. For repeated uses the compiler stores one PlanRel
per shared definition, after the root, in dependency order. A ReferenceRel
per use retains its own anchor and fields. Subtree ordinals are positive
and must refer to an earlier definition or originate in the root. Reject
cycles, inaccessible definitions and missing targets. The SQL projector
emits a single WITH declaration per shared subtree. Worksheet binding skips
CTE range variables and still authorizes each underlying physical source.

```mermaid
flowchart LR
  Inputs[Authorized inputs] --> Versions[Shared versions]
  Versions --> Count[Scalar count]
  Versions --> Ranked[Rank and group]
  Ranked --> Control[Shared control]
  Control --> Last[Ordered fetch of one row]
  Control --> Totals[Global aggregate]
  Count --> Output[Left joins and final projection]
  Last --> Output
  Totals --> Output
```

A scalar SELECT target must be uncorrelated, return one field and prove at
most one row through a global aggregate or a constant LIMIT 1. A left join
on true preserves the outer row and the empty-input NULL. Relation selection
retains only reachable definitions and remaps their ordinals on a clone.
Canvas uses the same validated relation index. One reference owns the
placement of its definition. Other references point at that same card
through distinct edges, so a repeated use cannot duplicate the graph.
A localized edit may change a definition with multiple readers only if
every reader still names that definition by its plan ordinal. Stage and
validate the edges and affected fingerprints before advancing the session.
Only a complete SQL compilation may reorganize the definition list.

For [#4308](https://github.com/dunay2/dvt/issues/4308), reuse an input
SELECT only when a validated Project has no expressions and emits all
input ordinals exactly once in order. Keep the output schema, aliases,
hidden ordering keys and the original authoring plan. Preserve the normal
lowering path for partial publication, computations, reordering and
shared range names.
Explicit materialization remains outside the profile. A nonrecursive CTE
can rename a prefix of its columns by position. Names take effect at the
definition boundary, after internal ordering has resolved. Reject more
names than fields, repeated effective names and misaligned set operands.
PostgreSQL documents the [WITH scope](https://www.postgresql.org/docs/16/sql-select.html#SQL-WITH).
See [the connected literal design](https://github.com/dunay2/dvt/issues/4156#issuecomment-7903719783)
for the validity interval and calendar cases.

```mermaid
flowchart LR
   Rows[Typed literal Reads] --> Set[Set with aligned fields]
   Set --> CTE[CTE output names]
   CTE --> Join[Interval join]
   Source[Authorized Read] --> Join
   Join --> Model[Substrait plan and field identities]
   Model --> SQL[Editable and execution SQL]
```

A literal branch owns one typed, required row with matching schema and
field ordinals. When a connected plan combines these rows with warehouse
data, only physical and producer Reads require publications, input edges
and connection authority. The compiler preserves duplications across
`UNION ALL` and resolves the JOIN predicates before ordering the result.
A literal cannot name an external source, use another producer's
identity, claim its lineage or supply authorization. Invalid row shapes
fail validation. A plan with no external input still requires the exact
single-row profile described below. An otherwise unused connection cannot
authorize an arbitrary derived query over constants. Apply the same
[classification when reopening a producer](https://github.com/dunay2/dvt/issues/4156#issuecomment-7906527947)
for downstream composition. Each external physical Read must still match
exactly one connected publication, including its relation identity and schema.

The [protected selection](https://github.com/dunay2/dvt/issues/4156#issuecomment-7905284422)
counts external dependency families. A UNION ALL assembled solely from
validated local rows remains part of its enclosing JOIN. Keep it in the
plan and SQL. Check the transitive inputs in postorder, including CTE
references. A branch with physical or producer data, a non-union set, or
an unrecognized shape retains the existing set profile. A JOIN mixed
with that external set still fails admission. The workload cardinality
and connection rules are unchanged.

For [the Q17 calendar](https://github.com/dunay2/dvt/issues/4156#issuecomment-7905190305),
apply [COALESCE](https://www.postgresql.org/docs/16/functions-conditional.html#FUNCTIONS-COALESCE-NVL-IFNULL)
as an ordered scalar projection after the outer JOIN. Keep the existing
`coalesce:any1` binding and result rule. Resolve a common representable type
for the operands before creating the invocation. A fallback integer can
widen to bigint or to a decimal when the whole input range fits. Require
the same physical type for other arguments and reject unknown types,
narrowing and implicit text conversions. An absent month and a month
containing only NULL inputs therefore yield numeric zero, while a genuine
negative total keeps its sign and precision.

An integer compared with a bigint is widened in the
canonical predicate. This preserves PostgreSQL comparisons, including a literal
bound on a ranking result. See [#4156](https://github.com/dunay2/dvt/issues/4156).

For [#4156](https://github.com/dunay2/dvt/issues/4156), a target may combine
a field with an integer literal through a typed arithmetic overload. Keep
PostgreSQL int4 arithmetic at int4 with overflow errors. This matters before
a UNION or SUM because widening an operand would change the aggregate type.
A literal beside a column is an expression per input row, including when
the input has zero rows. The source-free literal row remains separate.

```mermaid
flowchart LR
  Target[SELECT target] --> Operands[Bound fields and literals]
  Operands --> Catalogue[Exact admitted signature]
  Catalogue --> Project[Canonical Project]
  Project --> SQL[Editable and execution SQL]
```

Grouped and global `COUNT(*)` and `COUNT(field)` use the canonical `count`
aggregate with zero or one argument respectively and a required `i64` result.
`COUNT(DISTINCT field)` uses the same one-argument aggregate with
`DISTINCT` invocation. PostgreSQL ignores NULL and counts each remaining
value once. The result remains a required bigint in both projections.
`FILTER (WHERE predicate)` binds in the aggregate input scope and is carried
by the individual Substrait measure. PostgreSQL projection keeps the filter on
that measure, preserving the groups and the null behavior of `COUNT` and `SUM`.
The measure's column lineage includes fields read by its filter.
Grouped `HAVING` binds group keys and aggregate calls in the same scope as
the SELECT. The predicate reads the canonical Aggregate outputs. Measures
used only by the predicate remain internal to the plan. Typed integer
operands can widen to an admitted decimal comparison without rounding.
[A conditional sum](https://github.com/dunay2/dvt/issues/4156#issuecomment-7910969064)
uses the same overload selection as a sum over a field. Resolve the common
type of a searched CASE before constructing its canonical `IfThen`.
Keep the first true condition, the source fields read by each predicate and
the difference between a missing ELSE, an explicit NULL and a zero.

```text
WHEN predicates and result arms → bind the typed arms and infer NULL
  integer arms                  → IfThen i32     → sum:i32 → nullable bigint
  aligned bigint or decimal     → IfThen decimal → SUM     → nullable numeric
  unsupported or only NULL      → reject before saving
```

[A grouped CASE](https://github.com/dunay2/dvt/issues/4480#issuecomment-7932920487)
has two distinct evaluation points. Both use the same searched conditional
and numeric branch alignment. A conditional inside SUM reads each input
row. For addition, subtraction and multiplication with a bigint operand,
promote the integer operand to bigint before computing the result. Keep
the arithmetic checked at that width before widening for the aggregate.
Two integer operands retain integer arithmetic.

A conditional in the grouped SELECT reads the grouped output after HAVING.
Resolve calls against the original input and share identical measures with
SELECT and HAVING, including DISTINCT and FILTER. A calculated key such as
the first seven characters of a date key must match a grouped expression.
Bind references by ordinal in the grouped schema. Preserve the final column
order, aliases, null branches and source field identities. Reject ungrouped
fields, nested aggregates, unsupported result expressions and out-of-budget
trees before saving. Display the failing expression's diagnostic.
On reopening, the projected query can place the conditional in a SELECT
over grouped rows. Treat these rows as the current input when the SELECT
has no grouping or aggregate of its own. Preserve the checked expression
inside an explicit numeric cast. Repeated casts to the same built-in bigint
type have no effect. Reuse the same cast validation and depth budget for
this path.

```text
SUM(CASE ... THEN amount + delta ...) → row expression → aggregate
CASE ... ELSE SUM(amount) END         → aggregate → HAVING → projection
```

[PostgreSQL CASE resolution](https://www.postgresql.org/docs/16/typeconv-union-case.html)
ignores untyped NULLs when choosing a concrete numeric type. A group with
no qualifying non-null values yields NULL, including a measure with an
empty FILTER. Preserve the integer type through the conditional so the
[aggregate](https://www.postgresql.org/docs/16/functions-aggregate.html)
retains its checked bigint result.
[Widening branches](https://github.com/dunay2/dvt/issues/4156#issuecomment-7911316844)
uses the largest whole part plus the largest scale required by any result.
[The cast boundary](https://github.com/dunay2/dvt/issues/4156#issuecomment-7911419231)
keeps the built-in type name and modifier grammar in the source adapter.
Precision and scale must be separate modifiers in the parser output. A
quoted identifier containing parentheses cannot stand in for them.
The numeric policy works on the resolved types, independent of the SQL AST.
Integer widths come from the provider cast catalog. If the combination
cannot fit within precision 38, or the provider cannot widen without loss,
reject the expression. Keep every admitted fractional digit before and
after reprojecting the sum.
A grouped or moving decimal sum retains its input scale at precision 38.
Mixed int4 and decimal products and differences first widen the integer to
`decimal(10,0)`. Bind the exact Substrait result shape before constructing
the expression. Reject an operation if it would round a fractional digit.
Check overflow in execution SQL and the declared scale on re-entry.

`DISTINCT ON` with its keys at the start of `ORDER BY` selects the first
row per partition using the existing canonical row number and filter. The
temporary field never appears in the output. See [#4157](https://github.com/dunay2/dvt/issues/4157).

An admitted `NOT EXISTS` in a `WHERE` conjunction uses a canonical left
anti join. The inner `SELECT 1` binds through one source and an explicit
predicate. The output retains the outer scope and its field identities.
Nested set, grouping, limit and correlation within an OR are outside this profile.

### Expression scope inside an aggregate

An `AggregateRel` can group or aggregate fields computed by a previous
relation, including a projected window result. It cannot evaluate a window
inside its own grouping key, measure argument or filter. The shared iterative
expression evaluator enforces the same-level boundary, including under casts,
scalar calls and conditional branches. Schema analysis reports an invalid
schema and the PostgreSQL adapter independently rejects unsupported shapes
before emitting SQL. A field reference ends the walk at the input relation.
See [#3475](https://github.com/dunay2/dvt/issues/3475#issuecomment-7909086512)
and [PostgreSQL aggregate expressions](https://www.postgresql.org/docs/16/sql-expressions.html#SYNTAX-AGGREGATES).

### One SUM binding for SQL and visual authoring

[QA09](https://github.com/dunay2/dvt/issues/4135#issuecomment-7931933071)
uses the result of a first aggregation as the operand of the second.
Resolve the operand against its immediate input schema. The PostgreSQL
projection owns the admitted invocation, result type and any required cast.
The caller supplies the declaration anchor and the bound expression.

| Operand                              | Bound operand | Result                    |
| ------------------------------------ | ------------- | ------------------------- |
| integer                              | direct        | nullable bigint           |
| bigint                               | numeric(19,0) | nullable numeric(38,0)    |
| numeric(p,s)                         | direct        | nullable numeric(38,s)    |
| double precision in visual authoring | direct        | nullable double precision |

A string, unsupported type variation or inadmissible decimal has no binding.
The caller must not substitute a different field. SQL grouping and windowing
retain their own scope rules. A grouped measure uses this binding only after
its argument has been validated. Decimal window sums require a decimal result.
Changing a projection must not replace a checked integer sum with a decimal
one, discard a measure filter or narrow a decimal operand.

### A detail key and its grand total

For [Q13](https://github.com/dunay2/dvt/issues/4157#issuecomment-7905699173),
bind `GROUP BY GROUPING SETS ((k), ())` with a single input field in either
declaration order. Normalize the [AggregateRel groupings](https://substrait.io/relations/logical_relations/#aggregate-operation)
to `[0]` and `[]`. The detail key can be null even when its input is required.
The required i32 group index follows the measures, including hidden measures
used in HAVING. A SELECT may reference it as `GROUPING(k)`. It stays internal
when omitted from the target list.

```mermaid
flowchart LR
  K[Field k] --> A[Detail and grand total]
  A --> G[Nullable k]
  A --> M[Measures]
  A --> I[Required group index]
  G --> P[Project selected fields]
  M --> P
  I --> P
```

[PostgreSQL GROUPING](https://www.postgresql.org/docs/16/functions-aggregate.html#FUNCTIONS-GROUPING-TABLE)
returns zero for the detail rows and one for the grand total in this shape.
Derive it from group membership so that a real NULL key retains its own row.
Validate the canonical order again for supplied plans. The single-group editor
must reject a rewrite that would drop the total. Check identity, field types,
multiplicity and ordered results on empty input and on nullable joined data
after reopening the model.

### Lateral selections per input occurrence

[PostgreSQL evaluates a lateral subquery for each row on its left](https://www.postgresql.org/docs/16/queries-table-expressions.html#QUERIES-LATERAL).
The [correlation decision](https://github.com/dunay2/dvt/issues/4157#issuecomment-7909744809)
uses the same authorized source bindings, expression catalog and PostgreSQL
projector as a direct JOIN. Preserve duplicate outer rows even if every visible
value compares equal. A customer key alone cannot distinguish occurrences,
including two rows with different thresholds for the same customer.

```text
outer relation → number each occurrence ─┐
right relation ─────────────────────────┴→ join on the local predicate
 → rank within occurrence by the local order → keep the requested range
 → project outer fields and selected fields under their SQL aliases
 → apply remaining outer qualifications and the enclosing SELECT
```

For CROSS JOIN LATERAL, the corresponding comma form and inner joins, bind
the lateral SELECT against one local FROM item and the visible outer
bindings. Resolve local names before outer names. Expand an unqualified
star inside the lateral projection from the local item alone. Keep direct
right fields and their aliases, including fields omitted from the local
projection when they are needed for ordering. A bounded selection needs
its own order. Keep explicit directions and NULL placement. Reuse the
nonnegative i64 fetch bounds. Reject an unrepresentable bound. With no
range, the predicate alone determines membership and the enclosing ORDER BY
remains the only promised output order.

For LEFT JOIN LATERAL ... ON TRUE with a positive count or no count and zero
offset, apply the predicate as a left join before ranking. A missing match
then supplies a single null-extended row. Reject forms where a later
filter could discard that row. Reject unsupported modifiers, correlations outside the visible
scope, indirect output expressions, shadowed relation aliases
and missing inputs before saving. Keep the two helper ordinals private to
the plan. Reopen using the supplied read occurrences and compare names,
types, row multiplicity, nulls and any promised output order in PostgreSQL.

### Provenance at the boundary of a view

Bind an admitted PostgreSQL view such as `demo_sales_stage.staged_sales_lines`
to its authorized SourceRef and the observed field identities. The worksheet
and semantic editor can follow those fields through the generated model.
The exposed view is the read boundary. Its definition and underlying tables
require separately authorized lineage evidence under [#2945](https://github.com/dunay2/dvt/issues/2945).
Never fabricate base-table fields, read a definition on the user's behalf
or expand the connection scope during conversion.

Reject unsupported syntax as a whole, including other grouping sets, other
windows, ordinary DISTINCT, unregistered functions, unadmitted casts or
coercions, other correlated subqueries, USING, NATURAL and aliased joins,
parameters, writes and locking. Diagnose unsupported literal or native types
before admitting an executable projection.

## Worksheet proposals without physical inputs

The [bounded worksheet extension](https://github.com/dunay2/dvt/issues/3951#issuecomment-7171073963),
admitted as `GH-3951-WORKSHEET-CONSTANT-CANVAS-MODEL`, also accepts a single
explicitly aliased row of supported integer, Boolean and text literals without
`FROM`. The reported statement is `SELECT 1 AS comprobacion_editor_sql`.
Its canonical meaning is a pinned Substrait `Read` with one typed `virtualTable`
row, using the pinned expressions field. It is a real relational Model, rather
than an empty placeholder, synthetic physical table or saved raw SQL buffer.

The literal values, aliases and PostgreSQL types must survive compilation,
canonical SQL projection, preview, confirmation, save and reopen. Reject an
unsupported literal type or expression instead of widening or coercing it.
Malformed row count, schema/value mismatch and contradictory dependency facts
also reject the whole candidate. Unbound physical reads retain their existing
denial; an empty input list does not authorize a physical-table fallback.

An admitted literal row has no warehouse relation, producer reference or input
edge. Its selected connection is execution metadata and must be authorized in
the caller's tenant, project and environment before preview or execution.
Neither the absence of physical inputs nor a client-supplied connection grants
access. Keep physical Source provenance absent; do not invent a SourceRef or
claim a warehouse read to fill a provenance field.

`ProposeWorksheetCanvasModel` and `CompileCanvasModelSql` retain the existing
proposal/compiler boundary. `ProjectCanvasModelSqlContext` represents the genuine
zero-input namespace. `PreviewCanvasTransformRows` retains its protected,
bounded read-only execution path. Confirmation still revalidates context,
revision and SQL digest before the one `SaveWorkspaceGraphDraft` command.
Repeated conversion must retain existing revision/idempotency behavior and leave
no empty or orphaned Model. The dbt file destination keeps its existing contract.

An admitted worksheet proposal that cannot compile returns the compiler
diagnostic without a draft to confirm. Diagnostic positions locate worksheet
text only when binding left that text unchanged. The worksheet keeps the
query and model name when the user selects dbt. Publishing to that destination
still requires its own confirmation.

```mermaid
flowchart LR
  SQL[Aliased literal SELECT without FROM] --> Proposal[Existing worksheet proposal]
  Proposal --> Compile[Existing Model SQL compiler]
  Compile --> Row[One typed Substrait virtual row]
  Row --> Projection[Canonical PostgreSQL projection]
  Connection[Authorized selected connection] --> Preview[Existing bounded preview]
  Projection --> Preview
  Proposal --> Confirm[Explicit confirmation and currentness guards]
  Confirm --> Save[One existing graph draft save]
```

Required proof includes the exact reported statement through the integrated
worksheet-to-Canvas flow and reopen, a native PostgreSQL value/type oracle,
alias preservation, repeated conversion, denied connection authority and
malformed virtual rows. The original physical-input, producer and unsupported
SQL negatives remain in force.

When a worksheet proposal connects a file Model already placed on the Canvas,
`ProposeWorksheetCanvasModel` verifies the compiled producer and attaches the
observed PostgreSQL output to the existing definition. The proposed edge uses
the placement and preserves its relation and field identities. Reopening the
Model can therefore derive its Substrait input types from the same authorized
observation. Reopening or executing a saved model verifies its retained
publication against the current project revision. A stale revision blocks
execution until the user explicitly selects the current file Model.

On explicit reselection, the worksheet obtains a fresh descriptor from the
authorized producer. A matching connection, project and analysis revision, SQL
digest and ordered field contract allow it to renew the existing definition.
All placements keep their assigned relation and field identities. Changed field
names, order or types, stale selection evidence, a missing descriptor or revoked
access reject the proposal. Only confirmation persists the renewed definition.

### Direct source projection

[One direct SELECT](https://github.com/dunay2/dvt/issues/4506#issuecomment-7950833142)
shares the authorized result boundary with grouped joins. The physical result
and the editable Model use the same ordinal selection over a single named Read
and direct field Projects. Resolve the names from the admitted physical schema
or the complete logical publication respectively. Retain the protected input
inventory even for a subset of columns. A selected Read inside a larger plan
uses only its own resolved subtree.

```mermaid
flowchart LR
    Read[Admitted Read and direct Projects] --> Map[Map output ordinals to source columns]
    Map --> Target[Apply final names and materialization casts]
    Target --> SQL[One explicit SELECT]
    Other[Computed or nonlocal inputs] --> Existing[Existing operator boundaries]
```

Name every selected column explicitly, in output order. Omit an output alias
only when the direct reference supplies the exact public name without a cast.
Keep changed names, repeated references, duplicate-name disambiguation for
inspection and all materialization checks. Never replace the list with a star.
Preserve operator boundaries for producers, computed expressions, filters,
sorts and limits. Keep partial publications on the visibility-aware path.
The SQL emitter treats a view as a named relation. The optional
[inspection](postgres-sql-presentation.md) can retain the complete SQL when
the view definition falls outside the native evidence profile.

### Projecting a grouped physical join

[The grouped SELECT design](https://github.com/dunay2/dvt/issues/4504#issuecomment-7949287661)
applies in `SYS-ADAPTERS-POSTGRES-PROJECTION` after shared schema and source
admission. `ProjectCanvasTransformSql`, `PreviewCanvasTransformRows` and the
PostgreSQL projection for `PreviewPlan` and `StartRun` share this decision.
The saved plan, field identities, editable SQL and the opt-in
[SQL presentation rules](postgres-sql-presentation.md) stay independent of it.

```mermaid
flowchart LR
    Plan[Admitted Substrait and sources] --> Shape{One grouped join block}
    Shape -->|No| Nested[Existing SELECT boundaries]
    Shape -->|Yes| Bind[Bind physical columns by occurrence and ordinal]
    Bind --> Group[Join predicate, groups, measures and final order]
    Nested --> Output[Public names and output types]
    Group --> Output
    Output --> AST[PostgreSQL AST and existing renderer]
```

For two physical reads, an inner join, direct grouping keys and an optional
final ordering, the adapter can bind references in one SELECT. The SELECT
only mentions columns used by the join, groups, measures or final order.
The projection still reports the complete protected input schemas. Order by
the original bound key, preserving direction and NULL placement even when the
published expression has an output cast. Keep separate boundaries for shared
or external inputs, filtering, row limits, windows and grouping sets.

The editable route may use the same SELECT layout after
`ProjectCanvasModelSqlContext` resolves every logical occurrence and published
column. It binds only the logical names for the current model. A partial
publication follows the regular visibility rules. `CompileCanvasModelSql`
can bind that text again without adding layers. The layout may look through
a project forwarding all ordinals unchanged, or an adjacent identical sort
including direction and NULL placement. It never removes nodes from the plan.

For a decimal SUM over an exact widening of a physical bigint to
`numeric(19,0)`, PostgreSQL's native `sum(bigint)` already returns numeric.
The output retains the precision-38 check. A materialized column takes its
declared typmod once. An ordinary query must also retain PostgreSQL's
unconstrained numeric result metadata. A Substrait `sum:i64`, narrowing casts
and scale changes keep their own checks. Compare the original and emitted SQL
with an independent native query, including NULLs, duplicates, overflow,
ordered values, PostgreSQL type identifiers and modifiers, and stored schema.

## Presentation and currentness

Reuse the shared Monaco surface, visual tokens, resizable panels and existing
data table. The SQL pane opens between the semantic canvas and data drawer;
the semantic Workbench stays mounted. One toolbar exposes Validate, Execute
and Generate Model. There is no nested tab stack or automatic query on typing.

The SQL disclosure follows the [W3C Disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/):
the button's expanded state and controlled section agree, and the retained
section is hidden while collapsed. Its draft remains mounted and its data portal
belongs to the external drawer. The workspace's focused layout hook controls
resizing; the template remains passive.

In an authoring workspace, Edit SQL opens the editor with the prepared Model
SQL from the protected context. The inspector shows the same source. The
projection resolves its generated SQL against the published logical names and
columns. It removes direct projection layers while preserving the original JOIN
and predicate scopes, including explicit casts. A shape outside this
simplification profile retains its original projection. Manually entered SQL
and the physical presentation retain their own admission rules. Selecting
the database execution view requests the physical projection and exposes its
original SQL, readable SQL and simplification details. The two views reuse
the current draft revision. Switching views preserves the editor's open or
closed state. A read-only host offers the physical projection.

An admitted single literal row produces a direct SELECT with its canonical
output names for PostgreSQL inspection and preview. It needs no relation
catalog evidence. Physical materialization still applies its output casts.

The visual session's presentation model projects its save controls and SQL
inspection from the same transaction snapshot. While Apply is in flight, it
shows the saving state. Pending changes prompt to apply when Apply is enabled
and to complete editing while it is blocked. A clean session can inspect SQL
when its terminal matches the applied output. A clean draft without a matching
applied terminal reports that the output has no applied SQL.
When the contextual SQL editor is already open, the model view
shows the prepared SQL from that editor's current context immediately. See
[#4040](https://github.com/dunay2/dvt/issues/4040).

SQL results use the existing compact sample grid: search and actions precede
rows, with identity, counts and LIVE provenance in the footer. Revision and
execution semantics remain available in its disclosure. No additional heading,
summary block or query controller consumes the data drawer's working area.

Generate compiles the current buffer independently of loaded preview rows. If
compilation detects a stale context, the editor may refresh it once and compile
the same buffer against that context. Revision, cancellation and buffer guards
remain active across both attempts. A second stale response or other denial
leaves the SQL available to edit. Retained rows stay attributed to the previous
execution until explicitly refreshed.

Only one owner publishes into the data host at a time. Buffer, scope, Model or
input changes invalidate compilation receipts and mark retained rows stale.
Late responses cannot replace a newer buffer or context. Concurrent unapplied
visual edits block SQL generation. The existing Model navigation decision
coordinates apply/discard/stay for both editors and preserves rejected drafts.
When the protected semantic context changes, retain dirty lexical text but move
its discard baseline to the current context SQL. An acknowledged lexical source
remains the baseline only while its semantic digest matches that context.
Discard must never mark an obsolete semantic projection as clean.
Apply is a separate command phase: editing is locked while it runs, cancellation
uses its existing signal, and its actual acknowledgement survives the revision
change caused by that command. A restricted Read keeps its canonical field
ordinals while the logical SQL seed omits unpublished fields. Row dependencies
on an unpublished field reject the seed; no NULL filler or renamed identity is
introduced. Preview provenance is intersected with the actual canonical producer
closure, including transitive external producers.
The owning Model workspace synchronously blocks visual authoring while SQL Apply
is pending. The canvas remains mounted and becomes read-only/inert; cancellation
does not release that exclusion until the command settles. Namespace currentness
includes names, plugin/kind/role, placement references, path and metadata, so
renaming or rebinding an input invalidates visible receipts without rewriting
the user's SQL.

A graph revision can be published synchronously while the Apply command
still owns the editor. Defer the context read until the command settles,
including when React batches both pending-state updates. Read the current
revision once while the panel is open. Leave a closed or retired panel
inactive and retain the existing request cancellation rules. Applying an
unchanged proposal to an unchanged graph needs no new context.

The extracted SQL browser fixture remains a controlled-runtime support module in
the existing browser ownership registry. Its admission is checked against the
actual transitive scenario imports by the shared fixture-closure contract. This
adds no scenario, runtime, wildcard or alternate routing catalog.

## Conversion, revision and comparison

The worksheet prepares a proposal under the active Canvas authority. A failure
before a context exists can identify an unsupported construct and its location,
but cannot issue a context digest or authorize confirmation. Diagnostics for
bound SQL omit offsets when the original text differs. The comparison operator,
including null semantics, is never substituted. The worksheet can offer a dbt
handoff only for an authorized file and a matching configuration digest.

A committed worksheet proposal invalidates the existing scoped graph query.
A clean mounted Canvas adopts the returned revision and its canonical snapshot
together. Local authoring continues through compare-and-swap and explicit
recovery. Inspector changes remain local until submitted or reset. New cards
use free slots without shifting existing coordinates. A choice between valid
terminal graphs keeps Preview gated until selection without creating a problem.

The aggregate alias belongs to the intermediate field as well as the final
output. Earlier duplicate names are disambiguated by direct lineage or ordinal.
The worksheet supplies its original proposal request to SaveWorkspaceGraphDraft.
The API recompiles it under the authenticated scope and checks its digest
against the exact submitted graph. Fresh local relation and field IDs are
matched by declaration order, preserving references and plan bytes. A stale
retry can only replay the same receipt or return a conflict.

The PostgreSQL graph transaction binds the exact text to its creation revision,
digest, author, environment, project, tenant, Canvas and model. Removing that
model removes its comparison copy. ProjectCanvasModelSqlContext returns the
verified text only to its original principal after authorized context resolution.
It never becomes an executable substitute or part of the saved graph DTO.
Older models and other users have no comparison unless an authentic origin exists.

## Required proof

Contracts must reject forged context/provenance, unbounded SQL/rows and SQL in
the saved-Model DTO. Compiler tests cover supported constructs, identities and
whole-query rejection. A disposable native PostgreSQL oracle compares logical
source SQL with canonical rendering, including types, ordering, duplicates and
NULLs. API proof must show authorization, stale context and zero writes on
Execute. Browser proof covers validation, data, generation, navigation and
keyboard access on the actual integrated UI. Standard package checks, ARC,
governance refresh, prepush and exact-head PR acceptance remain required.
