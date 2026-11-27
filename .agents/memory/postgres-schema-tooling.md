---
name: PostgreSQL schema-tooling safety
description: Avoid destructive schema synchronization when Drizzle misreads composite constraints.
---

Do not accept truncation or use force to handle Drizzle Kit's attempts to re-add existing composite unique constraints in the raw/core schemas.

**Why:** the installed tool has reported existing composite constraints as new, then exited successfully at the shell level despite an interactive-prompt error. Its introspection does not reliably preserve composite-column order. A process exit code is not proof that a schema change was applied.

**How to apply:** inspect command output, compare intended constraints with PostgreSQL's live catalog, and use reviewed, targeted, non-destructive development DDL where needed. Verify raw-content fidelity and counts afterward. This is not permission for custom managed-production migrations; production schema changes still follow the platform's supported publish workflow.
