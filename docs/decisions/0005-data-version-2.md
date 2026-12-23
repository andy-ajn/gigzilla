# 0005: Data version 2, for friends and genres

- **Date:** 2026-12-23
- **Spec:** REQ-002
- **Status:** accepted

## Context

This is the first time the stored data changes shape, on a phone that holds real records. Older backups and exported spreadsheets must still open.

## Decision

- The database, the backup and the hidden copy in an export all move from version 1 to version 2. Each still opens version 1.
- The update only adds: new lists for friends, genres and waiting suggestions. No existing record is rewritten. The browser does it in one step, so if any part fails the old data is left as it was.
- A gig holds its friends' ids, and a band holds its genre's id. Either is left out when there is none, so older records already fit.
- The starting genres have fixed ids (such as `genre-rock`), the same on every phone.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| Add lists, leave old records alone | Little can go wrong; unfinished edits still match their gigs | Code must allow for a missing value |
| Rewrite every record in the new shape | Every record looks the same | Rewrites real data for no gain |

## Consequences

- A phone that has updated can't go back to the REQ-001 version of the app.
- Deleting a friend leaves the links on the gigs for 30 days, so restoring brings them back. No two friends can share a name, even if one is in Recently deleted.
- Waiting suggestions are kept apart from the records, like unfinished typing. They are **not** in the backup. Bands that were skipped are.
- `tests/fixtures/req-001/` holds a database, backup and export made by the REQ-001 version. Keep them, so later versions can be checked against them.
