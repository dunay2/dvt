---
id: R-20261222-FLOW-VIEW-REMOVAL
title: Removal of a changed Flow view
status: Mitigating
date: 2026-12-22
owners:
  - API
  - Web
severity: Medium
probability: Low
---

# Removal of a changed Flow view

A collaborator may save a new layout while the confirmation remains open.
A path alone would allow the original user to remove that new layout.

Opening the dialog reads the selected view and retains its content digest.
The API checks both permissions, the path, the digest and the stored V1
document in the same scope. The file adapter checks the digest under its
write lock. A concurrent change through the Files service returns a conflict.
Refresh the listing and inspect the new revision before confirming again.
The interface removes the entry only on a matching receipt.

Deleting a working copy preserves earlier Git commits. Content that was never
committed has no Git recovery point. Use a disposable view to verify this
operation. The lock coordinates writers that use the repository.

[Verification evidence](../evidence/ED-20261222-flow-view-removal.md)
covers the command, storage boundary and browser.
