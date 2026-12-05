---
title: Project edits can target an unauthorized or superseded scope
status: Monitoring
date: 2026-11-29
owners:
  - API
  - Web
severity: High
probability: Low
---

# Project edits can target an unauthorized or superseded scope

Project IDs can repeat across tenants. A link can outlive a grant, and two
operators can edit the same revision. The project catalog filters identities
through effective grants. The project update and GitHub binding check access
and revision at the persistence boundary. File writes check the active workspace
and the digest that was read. The editor preserves the draft after a conflict.

The GitHub App can have installations for several organizations. Configuration
assigns each installation to one tenant. Catalog reads and repository verification
use this mapping, and a bind verifies the selected branch with a read-only
installation token. Revocation or provider errors prevent a new binding.
The last saved binding identifies the recorded target; remote access is checked
again when changing it.

Environment creation authorizes the project selected in the request and
revalidates permission inside the same transaction that stores the environment
and scoped grant. A key on tenant, project and environment prevents duplicate
records. The environment becomes selectable through refreshed server grants.

[Implementation evidence](../evidence/ED-20261129-project-administration.md).
