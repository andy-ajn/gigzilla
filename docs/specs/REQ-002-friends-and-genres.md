---
id: REQ-002
title: Friends at gigs, and a genre for each band
status: verified
created: 2026-12-23
approved: 2026-12-23
release:
issue:
---

# REQ-002: Friends at gigs, and a genre for each band

## Problem

Gigzilla doesn't record who came to a gig or what kind of music a band plays. Andy can't look up the gigs he and a friend both went to, or see how much of his history is metal. Typing a genre for about 800 bands by hand would take hours.

## Outcome

Andy can say who came to each gig, fill in past gigs in bulk, and look gigs up by friend. Each band has one broad genre, mostly suggested by a free online music database and accepted by him 20 at a time.

## How it should work

**[Andy]** marks his decisions, from the interview on 23 December 2026 and the [product brief](../product-brief.md). **Everything else is a proposal, which he accepts by approving this spec.** REQ-001's words and rules still apply, except where "Changes to REQ-001" says otherwise.

### Friends

- Friends come from a kept list, and each gig links to any number of them. **[Andy]** Renaming a friend updates every gig. **[Andy]**
- Andy has no record of who came to past gigs, so they start with nobody and he adds friends when he likes. **[Andy]**
- **Who came?** is an optional part of the add and edit gig screens. It suggests existing friends, and typing a new name adds one. Friends can also be added from the Friends page.
- Same-name and similar-name rules work as for bands. Two friends who are both "Sam" need different names, such as "Sam B". Names can't contain commas, because commas separate friends in the spreadsheet.
- **Filling in the past:** open a friend, choose **Add to gigs**, tick gigs in a list that can be searched and filtered by year, and save once. Gigs that friend is already on are marked.
- **Looking up:** "Alex and Sam" means both were there; others may have been too. "Alex or Sam" means either was. There is no "only" choice.
- **Bands first:** looking up a friend opens on the names of the bands you've seen together, not a list of dates. **[Andy]** Bands seen most often come first, then A to Z, each with its number of gigs. A **Gigs** button switches to the dates and venues. "And" and "or" lookups work the same way. It always opens on bands.
- **Friend page:** above that list, the number of gigs together and the first and last gig. A band counts if it played a gig the friend was at. Upcoming gigs can have friends and are listed separately. Totals and stats cover past gigs only.
- **Deleting** a friend first says how many gigs it affects. The friend goes to Recently deleted for 30 days, and restoring puts them back on those gigs. Typing a deleted friend's name offers to restore them.
- **Joining** two friends works like joining bands. A gig that had both keeps one.

### Genres

- Each band has one broad genre from a short list Andy can edit. Metal may be split into up to 10. **[Andy]** The genre belongs to the band, so changing it changes it at every gig. **[Andy]**
- **Starting list:**

| Group | Genres |
| --- | --- |
| Metal (10) | Heavy metal, Thrash metal, Death metal, Black metal, Doom and stoner metal, Power and symphonic metal, Progressive metal, Metalcore and deathcore, Nu and alternative metal, Other metal |
| No group (12) | Rock, Alternative and indie, Punk and hardcore, Pop, Electronic, Hip hop, Soul and R&B, Blues and jazz, Folk and country, Reggae and ska, Classical, Other |

- **Other metal** replaces Industrial metal. **[Andy]** It is for metal that fits none of the other nine, including industrial metal.
- Filters and stats can show all metal together, or each metal genre alone.
- Andy can add, rename, join and delete genres. A new one can be marked as metal. The list starts with 10 metal genres, so an 11th is refused until one is joined or deleted.
- Deleting a genre in use asks which genre its bands move to, or leaves them with none. Joining and deleting genres can't be undone, except by restoring a backup.
- A genre set by hand on a band's page works offline. A suggestion never overwrites it.
- Joining two bands keeps the genre of the band being joined into, or the other's if it has none.

### Suggesting genres

The database is **MusicBrainz**, a free online music encyclopaedia. Suggestions from a free online database are Andy's choice. **[Andy]**

1. **Look up.** It starts only when Andy taps **Suggest genres**. It covers bands with no genre that he hasn't already reviewed. Bands added later wait for another tap.
2. **Progress.** It runs only while the app is open, and shows how many bands are done. Losing the signal, pausing or closing the app stops it. **Continue** carries on where it left off.
3. **Review.** Andy sees up to 20 at a time, fixes any that look wrong, then taps once to accept the rest. **[Andy]** Nothing is saved to a band until he accepts. **[Andy]** He can start before the lookup finishes, and review offline. Waiting suggestions and unaccepted fixes survive a restart.

- **Matching:** only an artist with the same name counts. Each suggestion shows the artist's country and description where given. If several artists share the name, the app uses the one the database ranks first and flags it as "Check this one".
- **Choosing the genre:** the database holds votes for detailed genres. A fixed table in the app maps those to the starting list, and the highest-voted one that maps is suggested. Industrial metal and other metal styles without their own genre map to Other metal. A plain "metal" vote also counts as Other metal, but only when the band has no votes for a more exact metal genre.
- **Edited list:** if a starting genre is renamed or joined, the table follows it. If it is deleted, nothing maps to it.
- **No suggestion:** if no artist or genre fits, the band appears in the review with a blank genre. Andy picks one or skips it. A skipped band isn't asked about again, but its genre can still be set by hand.
- **Busy service:** the app waits and tries again with growing gaps. After 5 tries in a row it pauses and says so. Busy never counts as "no genre".
- If a band is renamed, joined, deleted or given a genre while its suggestion waits, that suggestion is dropped.

### Spreadsheet and backup

- The export has two more visible columns, **Genre** and **Friends**, that can be edited in Excel and brought back. **[Andy]** Backups hold friends and genres too. **[Andy]** Andy is happy for people he sends the file to to see friends' names, which will be nicknames or first names. **[Andy]**
- **Column order:** Gig Log's ten, then Genre and Friends, then the hidden id columns. Both apps find columns by heading, so this is safe.
- The band's genre and the gig's friends repeat on every row. Friends are separated by commas. Their order doesn't matter.
- **One changed row is enough.** A changed Genre applies to the whole band, and a changed Friends cell to the whole gig. If rows for one band or gig are changed to *different* values, that change is skipped and listed.
- REQ-001's three-way comparison applies: Andy sees each change first, and is asked when both sides changed. New names go through the same-name and similar-name checks. A new genre is listed as new, and isn't marked as metal.
- If a row is also changed to a different band, its Genre cell is ignored unless that cell was edited too. Then it fills the new band's genre only if blank. If some bands split off into a separate gig, that gig starts with the same friends.
- **A missing column changes nothing.** It is not treated as cleared. This covers files exported before this release.
- **Added rows, and files the app didn't export:** a new row can fill in a genre for a band with none, or friends for a gig with none. It never changes ones already there.
- To move the genre list exactly, including which genres are metal, use a backup.

### Changes to REQ-001

REQ-001's file stays as it is. This spec overrides it in these places:

| REQ-001 says | From this release |
| --- | --- |
| "Nothing is sent anywhere" | One exception: while a lookup Andy started is running, band names go to `musicbrainz.org`. Friends, dates, venues and notes are never sent. As with any website, MusicBrainz can also see the phone's internet address and the app's web address |
| The id columns come straight after Gig Log's ten | Genre and Friends sit between them |
| An import from another spreadsheet never changes anything in the app | A new row may fill a blank genre or blank friends, as above |
| The backup reminder counts 10 changed gigs | Changing a gig's friends counts as changing that gig. 10 bands with a changed genre also trigger it. Other changes to the two lists count towards the 30-day reminder |

## Acceptance criteria

Today is **23 December 2026** unless stated. **Sample A** is the made-up spreadsheet in [REQ-001](REQ-001-add-edit-gigs.md#acceptance-criteria). **Sample B** is Sample A imported, plus:

| Friend | At these gigs |
| --- | --- |
| Alex | 14 March 2019, 18 January 2020, 19 January 2020, and 20 February 2027 (upcoming) |
| Sam | 18 January 2020, 19 January 2020, and 2 July 2022 at Town Hall |

Genres: Velvet Harbour is Thrash metal, Night Ferry is Doom and stoner metal, Paper Lanterns is Rock, and Tin Comets has none.

All automated lookups use a **fake database service** with made-up bands, never the real one.

**Friends**

- **AC1** (auto): Given Sample B, when I edit the 2 July 2022 Town Hall gig and type "al" under Who came?, then Alex is suggested. Picking Alex, typing "Jordan" and saving puts Alex, Sam and Jordan on the gig, and Jordan on the friends list. Typing "alex" uses the existing friend, "Jordam" asks "Did you mean Jordan?", and "Alex, Sam" typed as one name is refused with a reason. A gig saves with nobody added.
- **AC2** (auto): Given I have added Alex and a new friend "Jordan" to a new gig without saving, when the app is force-closed and reopened, then Continue brings both back, and Jordan is not yet on the friends list. When one gig is open for editing in two windows and I save different friends in each, the second window says it was changed elsewhere and doesn't overwrite the first.
- **AC3** (auto): Given Sample B, when I choose Alex **and** Sam, then I first see 4 band names with 1 gig each: Night Ferry, Paper Lanterns, Tin Comets and Velvet Harbour. Switching to Gigs shows exactly 18 and 19 January 2020. When I choose Alex **or** Sam, the bands are Night Ferry, Paper Lanterns and Velvet Harbour with 2 gigs each, then Tin Comets with 1. The gigs are those two plus 14 March 2019 and 2 July 2022 at Town Hall, with 20 February 2027 listed separately as upcoming.
- **AC4** (auto): Given Sample B, when I look up Alex, then the page opens on the names of 4 bands, in this order: Paper Lanterns and Velvet Harbour with 2 gigs each, then Night Ferry and Tin Comets with 1. Above them it says 3 gigs, first 14 March 2019, last 19 January 2020. The list of dates appears only after I tap Gigs, and opening Alex again starts on bands. Stats show 3 gigs each for Alex and Sam. Searching "sam" finds Sam.
- **AC5** (auto): Given Sample B and a new friend "Jordan", when I choose Add to gigs, filter to 2020 and tick both gigs, then filter to 2022, tick Town Hall and save once, then Jordan is on exactly those 3 gigs and their other friends are unchanged. Cancelling adds nothing.
- **AC6** (auto): Given Sample B, when I rename Alex to "Lex", then all 4 gigs show Lex. When I instead rename Sam to "Alex", the app asks whether to join them. Yes leaves one friend, Alex, on 4 past gigs and 1 upcoming gig, once each. No changes nothing.
- **AC7** (auto): Given Sample B, when I delete Sam, then the app first says 3 gigs are affected, and afterwards no page or filter shows Sam. If I then change the type of the 18 January 2020 gig and restore Sam, Sam is back on all 3 gigs and the new type stays. After 30 days Sam can no longer be restored.

**Genres**

- **AC8** (auto): Given a new or just-updated app, then the genre list is the starting list above. Adding an 11th metal genre is refused with a reason. In Sample B, renaming "Rock" to "Rock and roll" changes Paper Lanterns. Joining "Thrash metal" into "Heavy metal" moves Velvet Harbour. Deleting "Doom and stoner metal" says 1 band uses it, and either moves Night Ferry to the genre I choose or leaves it with none. A deleted genre doesn't come back after a restart.
- **AC9** (auto): Given Sample B with no signal, when I set Tin Comets to "Punk and hardcore" on its page, then it shows that genre at both its gigs and after a restart. Starting from Sample B each time: joining Paper Lanterns into Velvet Harbour leaves Thrash metal, and joining Night Ferry into Tin Comets leaves Doom and stoner metal.
- **AC10** (auto): Given Sample B, then the genre stats for past gigs are as below. Each genre's page lists its bands. The genre filter works alongside the year, type and city filters, and can pick all Metal, one genre, or "No genre yet". Searching "thrash" finds Thrash metal.

| Genre | Gigs | Bands | Sets |
| --- | --- | --- | --- |
| Metal (all) | 3 | 2 | 4 |
| Thrash metal | 2 | 1 | 2 |
| Doom and stoner metal | 2 | 1 | 2 |
| Rock | 2 | 1 | 2 |
| No genre yet | 2 | 1 | 2 |

**Suggesting genres**

- **AC11** (auto): Given 45 bands with no genre and one set by hand, when I tap Suggest genres and the lookup finishes, then no band's genre has changed and the first review shows 20. When I change one to Pop and accept, those 20 are saved, including Pop, and 25 are left, shown as 20 then 5. The band set by hand was never looked up. Leaving a review without accepting saves nothing.
- **AC12** (auto): Given a band with votes of thrash metal 67, heavy metal 41, metal 34 and hard rock 21, then Thrash metal is suggested. A name shared by 5 artists is flagged and shows the chosen artist's country and description. A band with only a differently named artist, or no votes, gets a blank genre. One with only industrial metal votes, or only "metal", gets Other metal. One with metal 10 and death metal 3 gets Death metal, and one with metal 10 and rock 3 gets Other metal. After I skip a band, the next lookup doesn't ask for it again. A band called `Tin "Comets" / Co` is looked up without an error.
- **AC13** (auto): Given a lookup of 45 bands, when the signal drops after 10, then it stops and says 10 of 45 are done. After closing and reopening with no signal, I can review and accept those 10. With a signal, nothing is requested until I tap Continue, and the first 10 aren't requested again. When the service answers "busy" twice and then works, the band gets its suggestion. After 5 busy answers in a row the lookup pauses with a message, and the band stays in the queue. Requests start at least 1 second apart, even with the app open in two windows.
- **AC14** (auto): Given Sample B, when I open, browse, edit, import, export and back up, then nothing is sent outside the app's own address. When I tap Suggest genres, the screen first says that band names will be sent to MusicBrainz. Requests go only to `musicbrainz.org` and contain no friend, date, venue or note. The browser blocks a request to any other address. The review screen and the More page credit MusicBrainz.

**Spreadsheet**

- **AC15** (auto): Given Sample B is exported, when I change Genre to "Heavy metal" on only the 14 March 2019 Velvet Harbour row, change Friends to "Alex, Sam, Jordan" on the 19 January 2020 row, clear Friends on one of the two 14 March 2019 rows, and set the two Paper Lanterns rows to "Pop" and "Electronic", then the preview says 0 new, 3 changed and 0 removed, and lists the Paper Lanterns genre as skipped. After I confirm, Velvet Harbour is Heavy metal at all 3 gigs, Jordan is on 1 gig, the 14 March 2019 gig has nobody, and Paper Lanterns is still Rock. Importing the file again says 0 changed. If I also changed Velvet Harbour's genre in the app after exporting, the preview shows both, with the app's selected.
- **AC16** (auto): Given Sample B is exported, when I import the file into an empty app, then every friend, link and genre is the same. Back in the original app it says 0 new, 0 changed and 0 removed. Gig Log's own `parseWorkbook` finds its ten columns first and in order, skips 0 rows, and gives the same totals as before. An export made by the REQ-001 version, or one with the Genre and Friends columns removed, says 0 changed and leaves friends and genres alone.
- **AC17** (auto): Given Sample B, when I import Sample A with Genre and Friends columns added, "Pop" and "Jordan" on every existing row, and two new rows for 5 December 2026 at Corner Arcade (Glass Orchard, "Pop", "Jordan"; Velvet Harbour, "Pop", "Jordan"), then the new gig has Jordan and Glass Orchard is Pop. Velvet Harbour is still Thrash metal, Tin Comets still has no genre, and no existing gig's friends change.

**Keeping data safe**

- **AC18** (auto): Given data saved by the REQ-001 version, with Sample A, a deleted gig and an unfinished edit, when the app updates, then every record is the same, the deleted gig can be restored, and the unfinished edit continues and saves without a false "changed in another window". If the update of the data fails part way (simulated), a message says so and the old data is intact. A REQ-001 backup restores with the starting genre list, no friends, and no genre on any band. A new backup of Sample B with one skipped band restores everything into an empty app, including the edited genre list. Restoring over existing data first shows friend and genre counts for both.
- **AC19** (auto): Given storage is full (simulated), when I save friends to 3 gigs or accept 20 genres, then none of them is saved, a message says why, and my choices stay on screen. Given a backup saved today and 12 gigs, adding Alex to 9 gigs brings no backup reminder and a 10th does. After another backup, accepting 20 genres brings the reminder too.

**On the phone**

- **AC20** (manual): On the Galaxy S24+, save a backup, then update the live app that holds real data. All totals, notes and Recently deleted items are the same as before. Tap Suggest genres, let at least 20 bands finish, then turn on flight mode part way. The app says it stopped, and the 20 can be reviewed. Turn flight mode off and tap Continue: it carries on from the same place.
- **AC21** (manual): Export from the phone, change one genre and one gig's friends in Excel, and import the file on the phone. The preview shows exactly those 2 changes, and both are there after confirming.

## Out of scope

- Several genres for one band, or a genre for each gig.
- Importing phone contacts, and friend photos or contact details.
- Notes, ratings and photos (REQ-003). Sharing (REQ-004).
- Automatic lookups, lookups while the app is closed, and other music databases.
- An "only these friends" lookup.

## Constraints

- **Devices and offline:** as in REQ-001. Everything except the lookup itself works offline.
- **No new library** should be needed.
- **Data versions:** the database and the backup both move up a version. Later releases must open both versions.
- **Tests:** the repo is public, so use only made-up bands and friends. Keep a small database, backup and export made by the REQ-001 version as test files.
- **MusicBrainz**, as tested on 23 December 2026 from Chromium:
  - It can be called directly from a web page. Search with `https://musicbrainz.org/ws/2/artist?fmt=json&query=artist:"name"`, then get genres from `/ws/2/artist/<id>?inc=genres&fmt=json`.
  - [The limit](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting) is one request a second. At two requests a band, 800 bands take at least 27 minutes. Search results also carry `tags`. The builder should check whether those can replace the second request.
  - 6 of 8 test bands got a "busy" answer (HTTP 503) even at 1.5 seconds apart. One that was checked asked for a 1 second wait (`retry-after: 1`). Obey that header when it is given.
  - Genre data has a [non-commercial Creative Commons licence](https://blog.musicbrainz.org/2018/11/02/musicbrainz-introducing-genres/), so the app must credit MusicBrainz.

## Impact on the code

- `core/model.js`: new friend and genre records. `purge` removes names no gig uses; friends and genres must not be caught by that. `saveGig` must keep links to a deleted friend. `gigFingerprint` must cover friends, but unfinished edits hold the old version's fingerprint and have no friends field (AC18).
- `store.js`: a version 2 upgrade step. Lookup progress should be saved apart from the main records, as drafts are. An ordinary save moves the shared revision number, which makes other windows reload everything, and that would happen about once a second.
- `core/backup.js`: `readBackup` calls a file damaged if any record list is missing, so version 1 needs its own path. Empty, erased, replaced and restored apps all need the starting genre list.
- `core/importfile.js`, `core/export.js`, `core/plan.js`: `readCopy` rejects any hidden copy that isn't version 1, and reads missing values as blank. It must accept old copies without treating genre and friends as cleared. `FIELDS` describes one set, so genre (band) and friends (gig) need their own comparison.
- `core/views.js`, `pages.js`, `forms.js`, `main.js`, `core/reminder.js`: filters, pages, stats, search, Who came?, More links and the reminder. The bottom bar already has 8 items, so Friends and Genres fit better under More.
- `index.html`: the security rule needs `connect-src 'self' https://musicbrainz.org`. `sw.js` already ignores other addresses.
- Wording to correct: "Everything stays on this device" (`pages.js`) and "Nothing you enter leaves this device" (`main.js`).
- Decision records: using MusicBrainz, and the new data version.

## Risks

- **The update touches live data.** This is the first time the stored data changes shape. Andy should save a backup before updating.
- **The lookup may take far longer than 27 minutes**, given how often the service was busy. The phone may also pause it when the screen locks. Progress is kept, so it can be done in several sittings.
- **Identifying the app.** MusicBrainz asks each app to name itself in a "User-Agent" header, which a web page may not be able to set. It could limit or block the app. Entering genres by hand always works.
- **Wrong suggestions.** Small local bands may match a bigger artist with the same name or not be listed, and a broad label such as "rock" can outvote a more exact one. The country, the flag and the review are the safeguards.
- **One cell changes a whole band or gig** in the spreadsheet, including clearing it. The preview must say how many gigs each change affects.
- **Friends' names travel with the export and the backup.** Andy accepts this for the export.

## Open questions

None.

## History

- 2026-12-23: Drafted.
- 2026-12-23: Andy's changes: "Industrial metal" became "Other metal", and looking up a friend opens on band names, not dates.
- 2026-12-23: Approved by Andy.
- 2026-12-23: Built. Ready for testing.
- 2026-12-23: Verified. All auto criteria pass. AC20 and AC21 are for Andy to check on the phone.
