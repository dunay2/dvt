---
title: ADR-0072 - StartRun request replay
status: Accepted
owner: Architecture / API / Web
last_reviewed: 2026-12-12
---

# ADR-0072 - StartRun request replay

## Context

After an accepted StartRun, the response can disappear before the client reads
its Run ID. Each uncorrelated POST allocates a different Run ID. Engine
deduplication therefore cannot link the second request to the first.

```mermaid
sequenceDiagram
  Browser->>API: StartRun
  API->>Runtime: Start with Run A
  API--xBrowser: Receipt for A is lost
  Browser->>API: Repeat StartRun
  API->>Runtime: Start with Run B
```

## Decision

The existing `POST /runs/start` accepts an optional `Idempotency-Key` with
shape `start-run:<UUIDv4>`. The API authorizes the command and then binds the
key digest, the authorized principal and workspace, and the canonical command
fingerprint to the UUIDv7 execution ID allocated under [ADR-0050](adr-0050-platform-owned-start-run-identity.md).
The fingerprint excludes the provisional server-generated Run ID. A changed
fingerprint conflicts, without exposing the original request or Run ID.

The durable binding is immutable and acquired before calling the existing
StartRun application service. Replays use the same Run ID across processes.
The existing engine intent and dispatch fence own execution deduplication.
A duplicate response reports an accepted receipt only when Run metadata
exists. An intent alone leaves the receipt unavailable and retryable. Every
replay is subject to current authorization.

Web retains the pending key for an exact request in tab session storage. An
accepted receipt clears that key. Ambiguous responses keep the key and permit
the user to retry the same plan. A later intentional execution after receipt
uses a fresh key. Clients that omit the optional header keep the current
uncorrelated command contract.

```mermaid
sequenceDiagram
  Browser->>API: StartRun + request key
  API->>Database: Bind authorized request to generated Run A
  API->>Runtime: Start with Run A
  API--xBrowser: Receipt for A is lost
  Browser->>API: Repeat StartRun + same request key
  API->>Database: Resolve identical binding to A
  API->>Runtime: Reconcile StartRun for A
  API-->>Browser: Receipt for A
```

## Validation

Prove concurrency, rejected key reuse, authorization before binding, stable
Run ID after a lost response, and two separate executions when the user
submits twice with different intent keys. Check that replays cannot present
an active intent as a persisted Run.
