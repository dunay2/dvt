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
exists. An active intent leaves the receipt unavailable and retryable. A
persisted `EXPIRED` intent proves that dispatch was never requested. If neither
a Run nor an active intent takes precedence, a replay of that request returns
HTTP 409 with reason `start_run_intent_expired`. Every replay is subject to
current authorization. The receipt probe reads both relations in the authorized
tenant's PostgreSQL transaction context under the existing row-level policies.

Web retains the pending key for the authenticated principal's type and ID
and the exact request in tab session storage. The existing session projection
supplies the principal. A different principal in the same tab receives a
separate key and the original principal can still recover their pending attempt.
An accepted receipt or explicit expiration response clears that key. Ambiguous
responses keep the key and permit the user to retry the same plan. After a
receipt or expiration, the next intentional execution uses a fresh key.
Expiration never triggers automatic submission. Clients that omit the optional
header keep the current uncorrelated command contract.

```mermaid
sequenceDiagram
  Browser->>API: StartRun + request key
  API->>Database: Bind authorized request to generated Run A
  API->>Runtime: Start with Run A
  API--xBrowser: Receipt for A is lost
  Browser->>API: Repeat StartRun + same request key
  API->>Database: Resolve identical binding to A
  API->>Runtime: Reconcile StartRun for A
  alt Run A persisted
    API-->>Browser: Receipt for A
  else A has expired before dispatch
    API-->>Browser: Expiration for A
    Browser->>Browser: Release key and wait for an explicit new Run
  else No final outcome
    API-->>Browser: Receipt pending for A
  end
```

## Validation

Prove concurrency, rejected key reuse, authorization before binding, stable
Run ID after a lost response, and two separate executions when the user
submits twice with different intent keys. Check that replays keep the key for
an active intent and release it after a terminal expiration. Check that a
bound expiration never launches another attempt and that a persisted Run takes
precedence over historical intent rows.
Prove that a different principal in the same tab cannot reuse the original
request key and that returning to the original principal preserves the retry.
