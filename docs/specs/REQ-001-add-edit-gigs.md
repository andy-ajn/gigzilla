---
id: REQ-001
title: Add and edit gigs in the app, with import, export and backup
status: verified
created: 2026-12-23
approved: 2026-12-23
release:
issue:
---

# REQ-001: Add and edit gigs in the app, with import, export and backup

## Problem

Gig Log only reads a spreadsheet. To add a gig or fix a mistake, Andy has to edit the spreadsheet and import it again, which he can't easily do on the go. His history is about 360 gigs, 828 bands and 1,241 sets since 1993.

## Outcome

Andy can add, change and delete gigs on his phone, with or without a signal. The app holds the master copy. The spreadsheet can come in and go out, and a backup file protects against a lost phone.

## How it should work

### Words used

- **The app**: Gigzilla, the new app. Gig Log is the existing one.
- **Gig**: one outing. That is one day at one festival, or one day at one venue. A three-day festival is three gigs.
- **Set**: one band playing at one gig. It equals one spreadsheet row.
- **Show**: Gig Log's word for the same thing as a gig here.
- **Past / upcoming**: a gig counts as past from the day after its date, by the phone's clock. Today's gig is still upcoming. This is Gig Log's rule.

### Counting

Gig Log's "gigs" number counts **rows marked as headliner**, not outings. A festival day with three headliners is 3 Gig Log gigs but 1 show. The app shows both numbers, each with its own label:

- **Gigs**: outings (Gig Log's shows).
- **Headline sets**: rows marked as headliner (Gig Log's gigs).

Different bands, sets, venues and stages, festivals and places are counted as in Gig Log. All totals cover past gigs only.

### Gigs and bands

- A gig needs a date, a venue or festival, and at least one band. Everything else is optional.
- A gig holds date, city, type, and venue or festival. A set holds headliner, international, T-shirt, notes, and the stage at a festival.
- A gig may have no headliner, one, or several. A band may play twice at one gig, after a warning.
- Two separate gigs at the same venue on the same day are allowed.
- Festival T-shirts (festival, year, type, description) can be added, edited and deleted.

### Names

- **Same name**: names match if they differ only in capitals, accents, punctuation, "&" or "and", or a leading "The". This is Gig Log's rule.
- **Similar name**: names of five or more letters that differ by one letter. The app asks; it never joins these by itself.
- **Rename everywhere** changes the one band, venue, festival or city record. The app remembers old names, so a later import still recognises them.
- **Change on this gig only** points that gig at a different band or venue. Other gigs don't change.

### Import

- The app reads the ten Gig Log columns and the optional "Festival t-shirts" sheet, using the same column matching, day-first dates and spelling merges as `gig-log/data.js`.
- Rows with the same date and festival, or the same date and venue where there is no festival, become one gig.
- If rows in one gig disagree on city or type, each set keeps its own value.
- Rows that look like exact duplicates are kept, as Gig Log does, and listed for checking.
- Before saving, the app shows a preview: what is new, already there, changed, removed, skipped and merged. Nothing changes until Andy confirms.
- If the app already holds data, there are two choices:
  - **Update from the spreadsheet** (the default). It adds new rows. If the file was exported from the app, it can also bring back edits, as described in the next section. For any other file it never changes or deletes anything in the app.
  - **Replace everything**. It asks for a backup first.
- Every imported set remembers its original date, band, venue and festival. That is how a row is recognised after it has been edited or deleted in the app.
- If a row changed in a file that was **not** exported from the app, such as Andy's original spreadsheet, the app keeps its own version and lists the difference. Without id columns it can't be sure which record the row belongs to.
- An import, restore or replace either finishes completely or changes nothing.

### Editing an exported spreadsheet

Andy can export, edit the file in Excel, and import it again. The app finds each row by its id and compares three things: the value when exported, the value in the file now, and the value in the app now. The export carries a hidden copy of the original values to make this possible.

| What happened since the export | What the preview does |
| --- | --- |
| Changed only in the spreadsheet | Shows before and after, ticked. Untick it to keep the app's value |
| Changed only in the app | Keeps the app's value |
| Changed in both, differently | Shows both and asks. The app's value is selected to start with |
| Cell cleared in the spreadsheet | Treated as a change to blank |
| Row added | Added as new. It joins an existing gig with the same date and venue or festival |
| Row removed | Listed, **not ticked**. Ticking it moves that band's set to Recently deleted |
| Deleted in the app | Stays deleted, and is listed |
| Edited to something unreadable, such as a bad date | That change is skipped and listed. The record stays as it was |

- **Names:** if every row for a band, venue, festival or city changes to the same new name, it counts as a rename everywhere. If only some rows change, only those gigs change. The usual same-name and similar-name checks apply.
- **Date, venue or festival:** if all of a gig's rows change the same way, the gig moves. If only some do, those bands become a separate gig, and the preview says so.
- The "Festival t-shirts" sheet follows the same rules.
- If the hidden copy is missing, for example because another program removed it, every difference is treated as "changed in both", so nothing is overwritten without asking.
- The app offers a backup before applying changes or removals.

### Export and backup

| | Export | Backup |
| --- | --- | --- |
| What for | Using the data in a spreadsheet | Getting everything back |
| File | `.xlsx` | One file that only the app reads |
| Holds | A "Data" sheet with Gig Log's ten columns in order, then the app's id columns; the "Festival t-shirts" sheet, also with ids; a hidden copy of the exported values | Everything, including deleted-gig markers, old names and settings |

Id columns hold hidden permanent codes, so the app knows its own rows when they return. If a code appears twice, for example because a row was copied in Excel, the copy is treated as a new row.

### Deleting

Deleted gigs, and bands removed from a gig, go to **Recently deleted** for 30 days. After that the details are removed. A small marker stays, so a later import doesn't bring them back uninvited.

### Assumptions accepted

These were the analyst's suggestions. Andy accepted them by approving the spec on 23 December 2026.

1. The app is an installable web app. The reasons are in the [product brief](../product-brief.md).
2. Deleted items can be recovered for 30 days.
3. The backup reminder shows inside the app when there are unsaved-to-backup changes and either 10 gigs have changed or 30 days have passed. "Not now" hides it for 7 days.
4. The first band on a new non-festival gig starts marked as headliner. "International" starts as it was for that band last time. Both can be changed.
5. Notes in this release belong to each band at a gig, as in the spreadsheet. Notes on the whole gig come in REQ-003, with ticket price and setlist.
6. The app keeps Gig Log's purple look and its dark and light modes.
7. The rules under "Editing an exported spreadsheet": Andy sees every change before it is applied, the app's value is preselected when both sides changed, and a row removed from the spreadsheet doesn't delete anything unless ticked.

## Acceptance criteria

All criteria use **23 December 2026** as today, unless they say otherwise. **Sample A** is this made-up spreadsheet, with headings in row 1:

| Row | Date | City | Band | Venue | Type | Head | Intl | Shirt | Notes | Festival |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | 14/03/2019 | Melbourne | Velvet Harbour | Corner Arcade | Tour | Y | Y | Y | | |
| 3 | 14/03/2019 | Melbourne | Paper Lanterns | Corner Arcade | Tour | | | | Great opener | |
| 4 | 18/01/2020 | Geelong | Tin Comets | River Stage | Festival | Y | Y | F | | Saltbush Festival |
| 5 | 18/01/2020 | Geelong | The Velvet Harbour | River Stage | Festival | | Y | | | Saltbush Festival |
| 6 | 18/01/2020 | Geelong | Night Ferry | Hill Stage | Festival | Y | | | | Saltbush Festival |
| 7 | 19/01/2020 | Geelong | Paper Lanterns | Hill Stage | Festival | | | | | Saltbush Festival |
| 8 | 02/07/2022 | Sydney | Night Ferry | Town Hall | Sideshow | Y | | | | |
| 9 | 02/07/2022 | | Tin Comets | ? | Tour | | Y | | | |
| 10 | 20/02/2027 | Melbourne | Velvet Harbour | Town Hall | Tour | Y | Y | | | |
| 11 | 31/02/2021 | Melbourne | Tin Comets | Corner Arcade | Tour | Y | | | | |
| 12 | 05/05/2021 | Melbourne | | Corner Arcade | Tour | Y | | | | |

Its "Festival t-shirts" sheet has one row: Saltbush Festival, 2020, T-shirt, "Black with dates".

**Adding and editing**

- **AC1** (auto): Given an empty app, when I add a gig on 5 December 2026 at "Corner Arcade", Melbourne, type Tour, with "Glass Orchard" as headliner and "Paper Lanterns" as support, then it shows 1 gig, 1 headline set, 2 bands and 2 sets. The gig is still there after the app is closed and reopened.
- **AC2** (auto): Given the add screen, when I save with no date, with no band, or with neither venue nor festival, then nothing is saved, the missing field is named, and what I typed stays. When I edit an existing gig and choose Cancel, the gig is unchanged.
- **AC3** (auto): Given "Velvet Harbour" exists, when I type "velv", then it is suggested. When I save "the velvet harbour", the existing band is used and no new band is made. When I save "Velvet Harbor", the app asks "Did you mean Velvet Harbour?", and choosing "No, it's a new band" makes a separate band.
- **AC4** (auto): Given Sample A is imported, when I rename "Paper Lanterns" everywhere to "Paper Lantern Club", then the app first says 2 gigs will change, and afterwards both show the new name. When I rename "Night Ferry" everywhere to "Tin Comets", the app asks whether to join the two bands. After I say yes there is one band with 4 sets; if I say no, nothing changes. Venues, festivals and cities can be renamed the same way.
- **AC5** (auto): Given Sample A is imported, when I change the venue to "Town Hall Geelong" on only the 20 February 2027 gig, then the 2 July 2022 gig still says "Town Hall".
- **AC6** (auto): Given Sample A is imported, when I delete the 14 March 2019 gig, then the app first shows its date, venue and 2 bands and asks me to confirm. Afterwards there are 4 gigs and 6 sets. When I restore it from Recently deleted, there are 5 gigs and 8 sets again, with the note "Great opener". Removing the only band from a gig offers to delete the gig instead.
- **AC7** (auto): Given I have typed a date, a venue and 2 bands but not saved, when the app is force-closed and reopened, then it offers "Continue" with all four entries filled in, or "Discard". Until I save, the totals don't change. The same works for an unfinished edit, and the saved gig stays as it was.

**Import**

- **AC8** (auto): Given an empty app, when I import Sample A, then past totals are 5 gigs, 4 headline sets, 4 different bands, 8 sets, 5 venues and stages (including "Unknown venue"), 1 festival and 3 places, plus 1 upcoming gig. These are the numbers Gig Log's own code gives for the same file.
- **AC9** (auto): Given Sample A, when the preview appears, then it lists row 11 (missing or unreadable date) and row 12 (no band) as skipped, showing what each row contains. It lists "The Velvet Harbour" as merged into "Velvet Harbour". It names any column it doesn't read. The report can be opened again later. Cancelling the preview changes nothing.
- **AC10** (auto): Given Sample A is imported, and I then rename "Paper Lanterns" everywhere to "Paper Lantern Club", change row 3's note to "Best opener ever", delete the 2 July 2022 Tin Comets gig, and add a gig on 5 December 2026 with one band, when I import Sample A again with one extra good row, then the preview says 1 new, 8 already here and 1 deleted here. After "Update from the spreadsheet", all four of my changes are still there and there are 9 past sets. Importing the same file once more says 0 new.
- **AC11** (auto): Given the app holds data, when I choose "Replace everything", then it says how many gigs will be lost and offers to save a backup first. It goes ahead only after I save one or tap "Replace without a backup". Cancelling changes nothing.
- **AC12** (auto): Given the app holds Sample A, when I import a photo renamed to `.xlsx`, or a spreadsheet with no Band heading, or restore a damaged backup, or restore a backup made by a newer version of the app, then a plain message says what is wrong and all records are unchanged.

**Editing an exported spreadsheet**

Each of these starts with Sample A imported into an empty app and then exported.

- **AC23** (auto): Given the exported file, when I change the 14 March 2019 Paper Lanterns note to "Best opener ever", clear that gig's Velvet Harbour T-shirt, change the 2 July 2022 Night Ferry venue to "Harbour Hall", add a row for "Glass Orchard" on 14 March 2019 at Corner Arcade, and import it, then the preview says 1 new, 3 changed and 0 removed, with before and after for each change. After I confirm, all four are in the app, there are 5 gigs and 9 sets, and the 20 February 2027 gig still says "Town Hall". Importing the same file again says 0 new and 0 changed. If I untick a change first, that record stays as it was.
- **AC24** (auto): Given that after the export I change the Paper Lanterns note to "Loud" in the app and to "Quiet" in the file, when I import the file, then the preview shows both with "Loud" selected. Keeping it leaves "Loud"; choosing the spreadsheet's gives "Quiet". A different record changed only in the app keeps its new value and is not listed as a spreadsheet change. With the hidden copy removed from the file, every difference asks in the same way.
- **AC25** (auto): Given I remove the 2 July 2022 Tin Comets row from the file, when I import it, then the row is listed as removed but not ticked. Confirming as it stands keeps 5 gigs and 8 sets. Ticking it gives 4 gigs and 7 sets, and it can be restored from Recently deleted. If I instead change that row's date to 31/02/2022, the change is listed as skipped and the record is unchanged.
- **AC26** (auto): Given I change both Paper Lanterns rows to "Paper Lantern Club" in the file, when I import it, then the preview shows one rename covering 2 gigs, and there are still 4 different bands. If I change only the 14 March 2019 row, only that gig changes, and there are 5 different bands.

**Export and backup**

- **AC13** (auto): Given Sample A is imported, a second gig is added at Town Hall on 2 July 2022, and there are separate bands "Velvet Harbour" and "Velvet Harbor", when I export and import that file into an empty app, then every gig, band, venue, festival, city, type, headliner, international, T-shirt, note and festival T-shirt is the same. The two Town Hall gigs stay separate, and so do the two bands. Importing the file back into the original app says 0 new, 0 changed and 0 removed.
- **AC14** (auto): Given the same export, when Gig Log's own `parseWorkbook` reads it, then it finds the ten columns, skips 0 rows, and gives the same headline sets and sets as the app. Dates are real dates, and a band called "=Sum" arrives as text.
- **AC15** (auto): Given an app with edited, deleted and upcoming gigs, when I save a backup and restore it into an empty app, then all records match, including Recently deleted, old names and the dark or light setting. When the app already holds data, restore first shows the backup's date and gig count beside the app's, and offers a backup.
- **AC16** (auto): Given a backup was saved today, when I add 9 gigs, then there is no reminder. When I add a 10th, a reminder appears that says to keep the file off the phone, such as in OneDrive or Google Drive. "Not now" hides it for 7 days. A new backup clears it. With 1 change it appears after 30 days; with no changes it never appears.

**When things go wrong, and dates**

- **AC17** (auto): Given the phone's storage is full (simulated), when I save a gig or import a file, then a message says it was not saved because storage is full. My typing stays on screen, every earlier record is unchanged, and I can still export or back up.
- **AC18** (auto): Given a gig dated 23 December 2026, then it shows as "Today" under Upcoming and is not in the totals. On 24 December 2026 it is in the totals and not under Upcoming, even if the app was left open overnight. I can edit it on both days. Entering a date more than 2 years ahead asks me to check it.

**Keeping what Gig Log does**

- **AC19** (auto): Given Sample A is loaded in both apps, then the app has Gig Log's year, type, city and band filters; search across bands, venues, places, festivals, notes and dates; band, venue, festival, place and year pages; stats sections; Upcoming; Calendar; On this day; T-shirts; and Data check. Lists and stats give the same results as Gig Log, except where "gigs" and "headline sets" are now shown separately. Searching "opener" finds the 14 March 2019 gig.
- **AC20** (auto): Given both apps run at the same web address with data in each, when the app is installed, updated, used, and its data erased, then Gig Log still opens offline with its records and colour setting unchanged. When Gig Log updates or erases its data, the app is unaffected in the same way.

**On the phone**

- **AC21** (manual): On the Galaxy S24+, install the app from Chrome and turn on flight mode. Adding, editing, deleting, searching, importing, exporting and backing up all work. A saved backup can be found in the phone's files and copied to OneDrive or Google Drive. Chrome's back gesture never throws away typing.
- **AC22** (manual): On the Galaxy S24+, import Andy's real spreadsheet into both apps on the same day. Headline sets match Gig Log's gigs, and the other five totals match. "Bands per show" on both Stats pages matches, which checks the new gigs number (Gig Log doesn't display its total of shows). The import takes under 10 seconds, and search results appear within 1 second of typing.

## Out of scope

- Friends and genres (REQ-002). Notes on the whole gig, ratings, photos, ticket price and setlists (REQ-003). Sharing (REQ-004).
- Videos, accounts, a server, and syncing between phones.
- Automatic backups, and reminders while the app is closed.
- Bringing changes back from a spreadsheet that the app didn't export. New rows are still added.
- A list of bands with no gig, such as a wish list.
- Reading Gig Log's stored data directly, or changing Gig Log.
- Undoing a join of two bands, other than by restoring a backup.

## Constraints

- **Devices:** Chrome on the Galaxy S24+. Use only features that Safari on iPhone also has, because friends will run copies later.
- **Offline:** everything works offline after the first open. Nothing is sent anywhere.
- **Storage area:** published at `andy-ajn.github.io`, the app shares one browser storage area (an "origin") with Gig Log. It needs its own names:

| Gig Log uses | The app must |
| --- | --- |
| Offline file caches named `gig-log-…`. On update it deletes every other cache starting `gig-log-` | Not start a cache name with `gig-log-`, and only delete caches with its own prefix |
| Database `gig-log`, version 1, store `kv` | Use a different database name, and never open `gig-log` |
| Setting `gig-log-theme` | Use its own prefix, and never clear all settings at once |

- Internal names must not depend on the app's name, which may change.
- The database and backup carry a version number. Later releases must open this release's data and backups.
- The records in the product brief (with ids) are the basis for the design, so REQ-002 to 004 only add to it.
- An app update must never interrupt or lose an unsaved entry.
- The repo is public. It must never hold Andy's spreadsheet or real records. Tests use made-up data.

## Impact on the code

The repo has no product code yet. In Gig Log, for reference only:

- `data.js`: `parseWorkbook`, `keyOf`, `toDate` and `showKey` hold the import, name and grouping rules. They have no screen code, so they are easy to reuse and test against.
- `app.js`: `gigCount` and `useShows` hold the two counting rules. `pastRows`, `stats`, `calendar`, `upcoming`, `search` and `more` hold the features to keep.
- `sw.js` and `theme.js`: the clashes in the table above.
- Gig Log's spreadsheet library only reads files. Writing `.xlsx` needs another library, which needs a decision record.

## Risks

- **Clearing site data.** Clearing Chrome's data for `andy-ajn.github.io` wipes both apps. The app should ask the browser for protected storage, show whether it was granted, and keep the reminder honest. The same may happen when either app is uninstalled; check on the phone.
- **A backup left on the phone** doesn't protect against losing the phone. The app can't tell whether it was copied elsewhere, so the wording matters.
- **Sharing files from Chrome.** Chrome may refuse to send some file types straight to OneDrive or Drive. Saving to Downloads must always work. Test early on the S24+.
- **Name merging can be wrong.** Two different bands may differ only by "The". The app follows Gig Log so totals match, and the preview lists every merge.
- **One name, two cities.** Gig Log treats "Town Hall" in two cities as one venue. The app does the same on import and lists such venues in Data check, so they can be split with "this gig only".
- **A festival row missing its festival name** becomes a separate gig, as in Gig Log. Data check should list days with both a festival and another gig.
- **Bringing edits back is the most complex part of this release.** The builder should do it last, after plain import and export work. Test early that Excel keeps the id columns and the hidden copy when a file is edited and saved.
- **Sorting part of a sheet in Excel** can separate ids from their rows, so many rows look changed. The preview should warn when more than a quarter of rows have changed.
- **Two copies open at once**, such as a Chrome tab and the installed app. An older screen must not overwrite newer changes. The builder needs a test for this.
- **An upcoming gig that didn't happen** counts as attended from the next day unless deleted, as in Gig Log.

## Open questions

None are open. Andy answered all four on 23 December 2026:

1. **Which number should be the big "gigs" number?** *Outings. Each day of a multi-day festival is its own gig.*
2. **If you edit an exported spreadsheet, should those edits come back into the app?** *Yes, unless too hard for the first version. It is practical because exported rows carry ids, so it is in this release (AC23 to AC26). The clash rules were the analyst's suggestion, accepted on approval.*
3. **Should the app hold bands you haven't seen yet?** *No. Andy meant adding gigs on the go, not a wish list. Bands are added by putting them on a gig.*
4. **What should the app be called?** *Answered by Andy, 23 December 2026: **Gigzilla**. It sets the repo name, web address and home screen name. A quick search found no concert app using it, but that is not a full check.*

## History

- 2026-12-23: Drafted.
- 2026-12-23: Named Gigzilla (question 4 answered).
- 2026-12-23: Questions 1 to 3 answered. Added bringing back edits from an exported spreadsheet (AC23 to AC26).
- 2026-12-23: Approved by Andy.
- 2026-12-23: Built. Ready for testing.
- 2026-12-23: Verified. All auto criteria pass; AC21 and AC22 wait for the phone.
