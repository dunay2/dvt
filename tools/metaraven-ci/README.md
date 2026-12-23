# MetaRaven CI Measurement

Initial Rust vertical slice for issue [#4521](https://github.com/dunay2/dvt/issues/4521).

## Scope

Read-only GitHub Actions collection, versioned JSON snapshot, execution statistics, conservative workflow dependency graph, Markdown/JSON/Mermaid reports and snapshot comparison. The CLI does not modify workflows, issues, branch protection or repository settings.

## Prerequisites

- Rust toolchain compatible with edition 2024.
- GitHub token with read access to repository metadata, Actions workflow runs/jobs and workflow contents.
- Set `GITHUB_TOKEN` in the environment. Never pass or persist the token in an output artifact.

## Commands

From this directory:

```bash
cargo test
cargo run -- ci collect --repo dunay2/dvt --days 30 --out snapshot.json
cargo run -- ci analyze --snapshot snapshot.json --out analysis.json
cargo run -- ci report --analysis analysis.json --format markdown --out report.md
cargo run -- ci report --analysis analysis.json --format mermaid --out graph.mmd
cargo run -- ci compare --base before-analysis.json --head after-analysis.json --out comparison.md
```

## Evidence semantics

- A missing timestamp is `UNKNOWN`, not zero.
- Runner-time is the sum of valid job intervals and may exceed wall time.
- The collector preserves run attempts independently.
- Critical path is emitted only when workflow YAML and executed jobs can be mapped without unresolved dependencies, all required durations are valid and the graph is acyclic.
- The workflow run API's `updated_at` is not treated as a completion timestamp. Wall time remains unknown unless an explicit completion timestamp is available.
- Workflow job display names do not always map to YAML job identifiers (notably matrices). Those graphs remain incomplete rather than guessing.
- Comparison currently checks repository identity and explicitly labels cohort compatibility as preliminary. Do not use its deltas as an acceptance claim until cohort compatibility is implemented.

This is an initial implementation, not a certified complete GitHub Actions model. Reusable workflows, matrix expansion and conditional job semantics can cause an explicit partial graph.
