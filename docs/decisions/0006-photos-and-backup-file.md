# 0006: How photos are stored, and the new backup file

- **Date:** 2026-12-26
- **Spec:** REQ-003
- **Status:** accepted

## Context

Hundreds of photos can take up hundreds of megabytes. Until now the app has read every record into memory at start, and has built and checked a backup as one block of text. Neither copes with that much data. A restore must still finish completely or change nothing.

## Decision

- A photo's details are an ordinary record. The picture itself is a file ("Blob") in a separate store in the same database, read only when it is shown or restored. Both are saved in one transaction.
- Each photo's details include its size and a check code (SHA-256), worked out when it is added.
- A full backup is one file: the records as text, then the pictures one after another. The browser joins the pieces without reading the pictures into memory.
- A restore checks the pictures one at a time, then saves everything in one transaction.
- Backup versions 1 and 2, which are plain JSON, still open.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| Records, then the pictures as they are | Little memory; no library; damage to one photo is easy to spot | Only this app can open it |
| Pictures as text inside the JSON, as now | One format | A third bigger, and all of it is in memory at once |
| A ZIP file | Other programs can open it | Needs a library, or our own ZIP code |

## What the test showed

On 26 December 2026, with 500 made-up photos in desktop Chromium, slowed to a quarter speed. This was a small test page, not the app.

| Photos | Backup file | Save | Check and restore | Most memory used |
| --- | --- | --- | --- | --- |
| 500 of 0.5 MB | 250 MB | 0.6 s | 3.1 s | 45 MB above idle |
| 500 of 1 MB | 500 MB | 1.0 s | 7.6 s | 49 MB above idle |

Cancelling a restore part way left all 500 photos in place.

## Details settled while building

- The file starts with one line of text that says what it is, its version, and how long the records are. Its check code covers that line and the records. Each picture has its own check code, so one damaged photo doesn't spoil the rest. Its name ends in `.backup`.
- The database, the backup and the hidden copy in an export move from version 2 to version 3. As in [0005](0005-data-version-2.md), the update only adds: two empty lists. No existing record is rewritten.
- A backup without photos, and any backup from before photos existed, keeps the photos on the phone for gigs that are in the backup.
- Prices are stored in whole cents, so totals are exact.
- If an edited spreadsheet splits one band off to a day of its own, the price, gig rating, gig notes and photos stay with the original gig. Copying the price would count it twice.

## Consequences

- The test was not on a phone. AC25 checks a real backup on the Galaxy S24+.
- Browsers can't share this kind of file straight to another app, so a backup is saved to the phone's downloads.
