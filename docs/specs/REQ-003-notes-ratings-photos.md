---
id: REQ-003
title: Notes, ratings and photos for each gig
status: verified
created: 2026-12-24
approved: 2026-12-26
release:
issue:
---

# REQ-003: Notes, ratings and photos for each gig

## Problem

Gigzilla records who played, where and with whom, but not what the night was like. There is nowhere to rate a gig, keep a photo, poster or ticket stub, or write about the whole night. The only notes are one short line for each band, buried in the edit screen, which is too slow to use while a band is on.

## Outcome

Andy can jot a note at the gig in two taps, rate the gig and any of its bands, and keep photos with it, all without a signal. Ticket price and setlists can be added too. All of it is in the backup, and everything except the photos is in the spreadsheet.

## How it should work

**[Andy]** marks his decisions, from his request on 24 December 2026, his answers on 26 December 2026, and the [product brief](../product-brief.md). **Everything else is a proposal, which he accepts by approving this spec.** Earlier specs still apply, except where "Changes to earlier specs" says otherwise.

Ratings, notes and photos are added on the gig's own page, not in the edit form. Everything here is optional.

### Notes

- **Gig notes** are new: free text about the whole night, over as many lines as you like. The notes each band already has stay as they are.
- **Quick note:** on the day of a gig, and until noon the next day, Home shows that gig at the top with **Add note** and **Add photo** buttons. Tap **Add note**, type, tap **Save**. That is two taps from opening the app, not counting the typing.
- Each quick note goes on a new line at the end of the gig notes. It never replaces what is there.
- If there are two gigs that day, each has its own buttons.
- The whole text can be read and edited on the gig's page. Unfinished typing is kept, as it is for gigs.
- Search finds words in gig notes and setlists.

### Ratings

- Rate the gig, and separately any band that played. **[Andy]**
- One to five stars, with half stars. **[Andy]** Tap a star for a whole number. Tap the same star again for the half below it, so tapping the fourth star twice gives 3½. **Clear** removes the rating.
- It saves as soon as you tap.
- A band or gig you haven't rated shows as "Not rated". It never counts as zero. **[Andy]**
- The gig's rating is your own overall score. It isn't worked out from the bands.
- A gig can be rated from its date onwards, not before.
- A band's page shows its average and how many times you've rated it. Stats gains **Top rated bands**, ten of them. (It also had Top rated gigs until Andy asked for that to go on 26 December 2026.) Equal averages go to the band rated more often, then A to Z.

### Photos

- Add photos from the camera or the gallery. **[Andy]** Several can be picked from the gallery at once. **Take photo** and **Choose photos** are separate buttons, because newer Android phones don't offer the camera inside the gallery picker.
- Photos only. Videos stay in the gallery. **[Andy]**
- Each photo belongs to one gig and is marked Concert, Poster or Ticket stub. **[Andy]** New ones start as Concert, and can be changed at any time.
- Posters and ticket stubs can be added to upcoming gigs.
- The gig's page shows small versions, grouped by kind, in the order they were added. Tapping one opens it full screen, where you can swipe to the next, zoom in, change its kind, save a copy to the phone, or delete it.
- **Size:** the app keeps its own copy, reduced to at most 2,048 pixels on the longest side. That fills a phone screen and keeps ticket print readable, at a fraction of the storage. The original in the gallery is never changed or deleted.
- **Location:** the app's copy leaves out hidden details, such as where the photo was taken.
- **Deleted photos** go to Recently deleted for 30 days, like gigs. They can also be deleted for good straight away, to free space. Deleting a gig takes its photos with it, and restoring the gig brings them back.
- Settings shows how many photos there are and how much space they use.

### Ticket price

- One amount for each gig, in Australian dollars: what you paid for your own ticket. **[Andy]** It is entered on the add and edit gig screens. Zero means free, and blank means not recorded.
- For a multi-day festival ticket, split the price across its days, and enter each day's share on that day. **[Andy, 30 December]**
- Stats shows the total spent and the amount for each year, with how many gigs have a price. Past gigs only.
- **[Andy, 30 December]** Each year also shows how many bands those tickets paid for, and the price per band: the year's spending divided by its bands.
  - A band counts every time it plays, even if you saw it twice that year. **[Andy]**
  - Only gigs with a price count, so a festival day with no price is left out, bands and all. A free gig adds its bands but no money.
  - A filter chooses which gigs count, but each price is still shared between every band on the bill.
- **[Andy, 31 December]** Under the years, Stats also shows the most expensive gig, the cheapest gig, the most expensive band on average, the most spent on one band, and the best-value gig for international bands.
  - Each ticket is shared evenly between every band on the bill, as in the price per band. A band's average is its shares divided by the times it was seen at gigs with a price.
  - Best value is the lowest ticket price for each international band, using the International tick on each band at the gig.
  - A free gig can't be the cheapest or the best value. It does count in a band's average, as $0. Each day of a festival is its own gig.
  - Ties show the latest gig, or the first band A to Z, and say how many others are the same.
  - Filters apply as they do to the years.

### Setlists

- Each band at a gig can have a setlist, a link to one (such as on setlist.fm), or both. **[Andy]** They are entered on the add and edit gig screens, folded away until tapped.
- The gig's page shows the setlist folded under the band. A link opens in the browser and needs a signal. Only web links (`http` or `https`) are accepted.
- The app doesn't fetch setlists. Nothing is sent until you tap a link.

### Backup

- A backup holds everything, photos included. **[Andy: photos come back when a backup is restored]**
- Settings offers two: **Save a backup**, with everything, and **Save without photos**, which is small and quick. **[Andy]** Each says roughly how big the file will be.
- Restoring a backup made without photos keeps the photos already on this phone, for gigs that are in the backup. Before going ahead, it says how many photos will be kept and how many removed.
- If some photos in a backup are damaged but the records are sound, the app says how many, and offers to restore everything else.
- A reminder also appears after 20 new photos. A backup without photos doesn't clear that part of the reminder.

### Spreadsheet

- The export gains six columns after Friends: **Gig rating**, **Band rating**, **Gig notes**, **Ticket price**, **Setlist** and **Setlist link**. They can be edited in Excel and brought back, by the same rules as Genre and Friends in REQ-002: a gig's value repeats on each of its rows, one changed row is enough, conflicting edits are skipped and listed, and a missing column changes nothing.
- An unusable value, such as a rating of 6 or a price of "lots", is skipped and listed.
- A row in a file the app didn't export can fill in these values on a new gig or a new band at a gig. It never changes ones already there.
- Photos are not in the spreadsheet.

### Changes to earlier specs

| Earlier spec says | From this release |
| --- | --- |
| REQ-001: Search looks through bands, places, notes and dates | Also gig notes and setlists |
| REQ-001: the reminder appears after 10 changed gigs or 30 days | Also after 20 new photos. A new note, rating, price or setlist counts as changing that gig |
| REQ-002: the id columns come straight after Genre and Friends | The six new columns sit between them |
| Product brief: a setlist belongs to a gig | It belongs to one band at a gig |

## Acceptance criteria

Today is **23 December 2026** unless stated. **Sample B** is the made-up data in [REQ-002](REQ-002-friends-and-genres.md#acceptance-criteria). **Sample C** is Sample B, plus:

| Gig | Gig rating | Band ratings | Price |
| --- | --- | --- | --- |
| 14 March 2019, Corner Arcade | 4½ | Velvet Harbour 5 | $89.90 |
| 18 January 2020, Saltbush Festival | 4 | Night Ferry 4, Velvet Harbour 4, Tin Comets 3 | $150 |
| 19 January 2020, Saltbush Festival | - | - | $0 |
| 2 July 2022, Town Hall | 3 | Night Ferry 5 | - |
| 20 February 2027, Town Hall (upcoming) | - | - | $95 |

It also has the gig note "Rained all day" and 3 photos on 18 January 2020, one of each kind. Test photos are generated pictures, not real ones.

**Notes**

- **AC1** (auto): Given a gig dated today and no signal, when I open the app, tap Add note, type "Great sound" and tap Save, then that note is on the gig after a restart. Adding "Two encores" the same way leaves both, on separate lines and in that order. The band notes are unchanged.
- **AC2** (auto): Given a gig on 23 December 2026, then its Home buttons show from 00:00 that day until 11:59 on 24 December, and are gone at 12:00, even if the app was left open. With two gigs that day, each note goes to the gig I chose. With no gig, there are no buttons.
- **AC3** (auto): Given I have typed a quick note without saving, when the app is force-closed and reopened, then it offers to continue with the text intact. When two windows each save a quick note to the same gig, both notes are kept. When I add a quick note while that gig has an unfinished edit, saving the edit loses neither.
- **AC4** (auto): Given Sample C, when I search "rained", then I find the 18 January 2020 gig. After I add "Paper Moon" to a setlist, searching "paper moon" finds that gig. A note containing `<b>` and several lines appears exactly as typed.

**Ratings**

- **AC5** (auto): Given a past gig with three bands, when I tap the fourth star for the gig and tap the fourth star twice for one band, then the gig shows 4 and that band 3½ after a restart. The other two bands say "Not rated". Clear returns a rating to "Not rated". A gig dated tomorrow can't be rated, and one dated today can.
- **AC6** (auto): Given Sample C, then Top rated bands is Night Ferry 4½ (2 ratings), Velvet Harbour 4½ (2), Tin Comets 3 (1), and Paper Lanterns isn't listed. Stats has no Top rated gigs section. Velvet Harbour's page shows an average of 4½ from 2 ratings.
- **AC7** (auto): Given a screen reader or keyboard, then each rating can be read and set, including halves, and every star is at least 44 by 44 pixels on a screen 320 pixels wide.

**Photos**

- **AC8** (auto): Given no signal, when I choose 3 pictures for a gig and mark one as a Ticket stub, then all 3 show on its page after a restart, each under its kind, and each opens full screen. From there I can move to the next, change the kind and save a copy. Take photo asks the phone for its camera.
- **AC9** (auto): Given a 4,000 by 3,000 picture that is stored sideways and holds a location, when I add it, then the app's copy is 2,048 by 1,536, the right way up, and holds no location. An 800 by 600 picture stays 800 by 600.
- **AC10** (auto): Given I choose two pictures, a video and a file that isn't a picture, then the two pictures are added, and a message names the other two and says why they weren't.
- **AC11** (auto): Given Sample C, when I delete one photo, then it can be restored from Recently deleted for 30 days, and not after. Choosing to delete it for good removes it at once and frees its space. When I delete the 18 January 2020 gig and restore it, its notes, ratings, price and photos are all back.
- **AC12** (auto): Given storage is full (simulated), when I add a photo, then a message says it wasn't added because storage is full, no part of it is kept, and the gig is unchanged. If the third of five photos fails, the first two are kept and the message says three weren't added.
- **AC13** (auto): Given 500 photos of about 0.5 MB each, then Home opens without loading any of them, and the gig's page loads only its own. Settings shows 500 photos and the space they use.

**Price and setlists**

- **AC14** (auto): Given Sample C, then Stats shows $239.90 spent across 3 gigs with a price: $89.90 in 2019 and $150.00 in 2020. The upcoming gig isn't counted. The price per band is $44.95 in 2019, for 2 bands, and $37.50 in 2020, for 4. The most expensive gig is $150.00 and the cheapest is $89.90, not the free one. On the edit screen, "$45", "45" and "45.00" all save as $45.00. "-5" and "lots" are refused with a reason.
- **AC15** (auto): Given a gig with two bands, when I add a five-line setlist and a link to one of them, then both show under that band only, with the lines in order. A link starting `javascript:` is refused.

**Backup and spreadsheet**

- **AC16** (auto): Given Sample C with a deleted photo, when I save a full backup and restore it into an empty app, then every record, rating, note, price, setlist and photo is the same, including Recently deleted. Each photo is identical, byte for byte. A backup with 500 photos of about 0.5 MB each saves and restores.
- **AC17** (auto): Given a backup of Sample C made without photos, when I restore it on an empty app, then everything but the photos is back, and it says so. When I restore it over Sample C after adding a photo to a gig made since the backup, it first says 3 photos will be kept and 1 removed, and that is what happens.
- **AC18** (auto): Given a full backup in which one photo is damaged, then the app says 1 photo can't be read and offers to restore the rest. If the records are damaged or the file is cut short, it is refused and nothing changes. Backups made by the REQ-001 and REQ-002 versions still restore.
- **AC19** (auto): Given a full backup was saved today, when I add 19 photos to one gig, then there is no reminder. The 20th brings it. A backup without photos leaves the reminder there, and a full one clears it.
- **AC20** (auto): Given Sample C is exported, when I import it into an empty app, then all six new values are the same everywhere, including line breaks. Importing it back into the original says 0 new, 0 changed and 0 removed. When I change one Band rating to 2, one Gig rating to 6, and one of the two rows' Ticket price for 14 March 2019 to 95, then the preview shows 2 changed and lists the 6 as skipped.
- **AC21** (auto): Given an export made by the REQ-002 version, when I import it over Sample C, then it says 0 changed and no rating, note, price or setlist is lost. Gig Log's own `parseWorkbook` reads a new export with 0 rows skipped and the same totals as before.

**Keeping data safe**

- **AC22** (auto): Given data saved by the REQ-006 version, with Sample B, a deleted gig and an unfinished edit, when the app updates, then every record is the same, and the unfinished edit continues and saves without a false "changed in another window". If the update fails part way (simulated), the old data is intact.
- **AC23** (auto): Given Sample C, when I choose Replace everything or Erase everything, then it first says 3 photos will be lost, and afterwards none is left in storage. Adding, viewing and backing up photos sends nothing outside the app's own address.

**On the phone**

- **AC24** (manual): On the Galaxy S24+ in flight mode, take a photo with the app and choose three from the gallery. All four appear the right way up. A ticket stub's print can be read when zoomed in. Check whether the photo taken with the app is also in the Samsung gallery.
- **AC25** (manual): Save a full backup with at least 50 photos, copy it off the phone, and restore it on another device or in another browser. The photos are there.
- **AC26** (manual): At a real gig, or in a dark room, add a note and a rating one-handed. Both are quick enough to use.

## Out of scope

- Videos, sound recordings, tour names and seats.
- Editing photos, captions, tagging friends in photos, and one page showing every photo.
- Photos that belong to a band or a festival rather than a gig.
- Fetching setlists or posters from the internet.
- Prices in other currencies, and costs such as travel or merchandise.
- Filtering gigs by rating. Sharing (REQ-004).

## Constraints

- **Devices and offline:** as in REQ-001. Everything works offline, except opening a setlist link.
- **No new library** should be needed: the browser can resize pictures itself.
- **Data versions:** the database, backup and hidden spreadsheet copy each move up a version. The update only adds to old records, as in [decision 0005](../decisions/0005-data-version-2.md).
- **Tests:** the repo is public, so use only made-up data and generated pictures. Keep a database, backup and export made by the REQ-006 version as test files.
- Notes and setlists can each hold up to 10,000 characters, which fits in one Excel cell.

## Impact on the code

- `store.js`: a version 3 step. Keep picture data in its own store, apart from the photo's details. `load()` reads every record into memory at start, so pictures must not be in `RECORDS`. A photo and its details must be saved, or removed, together.
- `core/model.js`: photo records; rating, notes and price on gigs; rating and setlist on sets. `purge` must remove expired photos and their pictures. `text()` squeezes line breaks into spaces, so notes and setlists need their own tidy-up.
- `gigFingerprint`: leave out ratings, photos and gig notes, which aren't on the edit form, so they don't cause a false "changed in another window". New form fields must not change the code for a gig that doesn't use them (AC22).
- `core/backup.js`, `files.js`: the backup is one block of JSON text, built and checked in memory. That won't cope with hundreds of megabytes, so photos need a different container. `openRestore` reads the whole file as text, and must still read versions 1 and 2.
- `core/importfile.js`, `core/export.js`, `core/plan.js`: six more columns, compared by gig or by band. Both apps match whole headings, so "Gig notes" won't be mistaken for "Notes".
- `core/reminder.js`: count new photos, and tell the two kinds of backup apart.
- `pages.js`, `forms.js`, `main.js`, `core/views.js`: the gig page, Home, Stats, search, Recently deleted and Settings.
- `index.html`: the security rule allows pictures only from the app's own files and `data:`. Showing stored photos needs `blob:` added.
- Decision records: how photos are stored, and the new backup file.

## Risks

- **Backups get big.** At a guess of 0.5 to 1 MB a photo, 500 photos make a file of 250 to 500 MB. The builder should measure this on real phone photos early. If it is too slow on the S24+, stop and rethink the backup before building the rest.
- **The app may hold the only copy.** A photo taken from inside a web app may not be saved to the phone's gallery. AC24 checks it. If it isn't, the app should say so beside Take photo, and suggest using the camera app first for shots that matter.
- **Clearing Chrome's data deletes the photos too.** Until now a lost phone cost only typing. The backup matters more from this release.
- **The phone may close the app while the camera is open**, to free memory. The photo would be lost, but nothing already saved should be.
- **Camera and gallery buttons vary by phone.** [Android 14 stopped offering the camera](https://docs.oracle.com/en/cloud/paas/app-builder-cloud/abcrn/vbs-40370-camera-component-not-invoking-camera-chrome-android.html) from some picture buttons in Chrome. Test on the S24+ before building the rest of the photo screens.
- **Some photo formats can't be read by Chrome**, such as HEIF, which Samsung phones can be set to use. They are refused with a reason, as in AC10.
- **This is the largest update to live data so far.** Andy should save a backup before updating. An updated phone can't go back.

## Open questions

None are open. Andy answered all four on 26 December 2026:

1. **What rating scale?** *Five stars, with half stars.*
2. **Should a normal backup include the photos?** *Yes, with a second button to save a small one without them.*
3. **What does ticket price mean?** *What you paid for your own ticket, in Australian dollars, with a yearly total in Stats.*
4. **Does a setlist belong to each band, or to the whole gig?** *Each band.*

## History

- 2026-12-24: Drafted from Andy's request and the product brief.
- 2026-12-26: Andy answered the four questions, agreeing with each suggestion. No change to the behaviour.
- 2026-12-26: Approved by Andy.
- 2026-12-26: Built. Small choices made while building are in decision 0006.
- 2026-12-26: Verified. See the [test report](../test-reports/REQ-003.md). AC24 to AC26 are for Andy to check on the phone.
- 2026-12-30: Andy asked for the number of bands and the price per band for each year in Stats. A band counts every time it plays, and festival prices are entered per day, not all on one day. Changed Ticket price and AC14.
- 2026-12-31: Andy asked for five more price stats: most expensive and cheapest gig, most expensive band on average, most spent on one band, and best value for international bands. How a ticket is shared, and how free gigs and ties work, are Claude's choices. Changed Ticket price and AC14.
