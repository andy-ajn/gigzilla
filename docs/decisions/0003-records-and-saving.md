# 0003: How records are stored, saved and recognised

- **Date:** 2026-12-23
- **Spec:** REQ-001
- **Status:** accepted

## Context

Later releases must open today's data and backups, two open windows must not overwrite each other, and an import must recognise rows that were since edited or deleted.

## Decision

- Gigs, sets, bands, venues, festivals, cities and T-shirts are separate records, each with a permanent random id. Cities get a record, though the product brief doesn't list one, because REQ-001 lets a city be renamed everywhere.
- Every change is worked out in memory, then saved in one database transaction. Each save checks that nothing else was saved since. If something was, the change is worked out again on the newer records.
- Each imported set keeps its original date, band, venue and festival. After 30 days a deleted item becomes a marker holding only ids and one-way codes made from those details.
- The database and the backup both start at version 1. The backup is one JSON file with a check code that shows damage.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| Separate records | Renaming is one change; friends and photos can be added later | More rules to write |
| One block of data, as in Gig Log | Simple | Every save rewrites everything; two windows can overwrite each other |

## Consequences

- A gig needs a venue or a festival. A festival set with no stage points to "Unknown venue", as in Gig Log.
- A later release that changes the shape of a record must raise the database or backup version and convert older data.
- Photos (REQ-003) may need a different backup container. The version number allows for that.
- The one-way codes hide names from a casual look. They are not strong protection.
