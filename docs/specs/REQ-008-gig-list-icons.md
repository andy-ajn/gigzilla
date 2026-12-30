---
id: REQ-008
title: Icons on gig lists for friends and ticket price
status: verified
created: 2026-12-30
approved: 2026-12-30
release:
issue:
---

# REQ-008: Icons on gig lists for friends and ticket price

## Problem

A gig list shows the name, date, place and number of bands. To see whether you've recorded who came, or what the ticket cost, you have to open each gig. That makes it slow to find the gigs where something is still missing.

## Outcome

With one setting turned on, you can scan a gig list and see which gigs have friends on them and which have a ticket price.

## How it should work

**[Andy]** marks his request of 30 December 2026. **Everything else is a proposal, which he accepts by approving this spec.**

### The icons

- **People icon [Andy]:** shows when at least one friend is on the gig. It is the same icon as the Friends tab. Friends in Recently deleted don't count.
- **Dollar icon [Andy]:** shows when the gig has a ticket price. It sits to the right of the people icon. A price of $0 counts, because you have recorded that it was free.
- **Nothing recorded, no icon.** The space stays empty. A gig with no people icon could mean you went alone or that you haven't added anyone: the app doesn't know which.
- **Position:** just left of the number of bands. **[Andy]** The icons line up down the list, including on gigs with one band, which show no number.
- The icons are only for looking at. Tapping anywhere on the row still opens the gig.

### Where they show

- On every list that shows the number of bands beside each gig: the Gigs page; Next up and On this day on Home; the Calendar's list; search results; and the gigs on a band, venue, place, festival, year or friend's page.
- The Upcoming page is left as it is. It shows a countdown, such as "In 59 days", instead of the number of bands.

### The setting

- Settings, under Appearance, gets one tick box: **Show icons on gig lists**. A line under it explains the two icons. **[Andy: a setting]**
- It is **off** until you turn it on. **[Andy]**
- One tick box controls both icons.
- The choice is kept on this phone, like the sort order on Bands and Friends. It isn't part of a backup.

## Acceptance criteria

Today is **23 December 2026**. **Sample D** is **Sample C**, the made-up data in [REQ-003](REQ-003-notes-ratings-photos.md#acceptance-criteria), with Alex taken off the 14 March 2019 gig.

- **AC1** (auto): Given a new app, or one updated from the version before with its records in place, then Show icons on gig lists is not ticked, and no gig list shows either icon.
- **AC2** (auto): Given Sample D, when I tick Show icons on gig lists, then the Gigs page shows exactly this, with each icon left of the number of bands and people left of dollar:

| Gig | People | Dollar | Bands |
| --- | --- | --- | --- |
| 2 July 2022, Unknown venue | - | - | - |
| 2 July 2022, Town Hall | Yes | - | - |
| 19 January 2020, Saltbush Festival | Yes | Yes ($0) | - |
| 18 January 2020, Saltbush Festival | Yes | Yes | 3 bands |
| 14 March 2019, Corner Arcade | - | Yes | 2 bands |

- **AC3** (auto): Given Sample D with the setting on, then the 20 February 2027 gig shows both icons in Next up on Home and in the Calendar. The 18 January 2020 gig shows both on the pages for Velvet Harbour, Saltbush Festival, Geelong, 2020 and Alex (under Gigs). The Upcoming page shows neither icon.
- **AC4** (auto): Given Sample D with the setting on, when I add Alex to the 14 March 2019 gig, then it gains the people icon. When I clear its price, it loses the dollar icon. When I delete Sam, then Town Hall loses its people icon and 18 January 2020 keeps it, because Alex is still there. Restoring Sam brings Town Hall's icon back.
- **AC5** (auto): Given the setting is on, when I close and reopen the app, then it is still on. When I untick it, every icon goes and the lists look as they did before this change.
- **AC6** (auto): Given the setting is on, when I restore a backup or erase everything, then the setting stays on. When it is off, restoring a backup made on a phone where it was on leaves it off. Turning it on or off doesn't count as a change since the last backup.
- **AC7** (auto): Given the setting is on and the phone is 320 or 384 pixels wide, in dark and light mode, then nothing on the Gigs page overlaps, is cut off or makes the page scroll sideways, including a gig with a 60-letter name and 12 bands. People icons line up with each other down the list, and so do dollar icons. The tick box's tap area is at least 44 pixels high.
- **AC8** (auto): Given a screen reader, then a row with both icons also reads "With friends" and "Ticket price added", and a row with neither reads as it does now.
- **AC9** (auto): Given no signal, then the setting and icons work. Backups and spreadsheets hold the same records with the setting on or off.
- **AC10** (manual): On the Galaxy S24+, the icons are easy to tell apart at a glance in dark and light mode, and the lists don't feel crowded.

## Out of scope

- The Upcoming page.
- A separate setting for each icon.
- Filtering or sorting gigs by whether they have friends or a price.
- Marking a gig as "went alone".
- Icons for anything else, such as notes, ratings, photos or setlists.
- Showing the price itself, or friends' names, in the list.

## Constraints

- **Devices and offline:** as in REQ-001. No new library.
- **No change to the stored records**, the backup format or the spreadsheet.
- The setting's stored name starts with `gig-diary-`, following the storage names table in [REQ-001](REQ-001-add-edit-gigs.md). If the phone can't save it, the choice lasts until the app closes.
- Tests use made-up data only.

## Impact on the code

- `app/js/pages.js`: `gigList()` draws all the lists above, so the icons are added once. Each row already carries `friendIds` (without deleted friends) and `price`. `sortOf()` and `setSort()` show how a choice is kept on the phone.
- `app/js/ui.js`: `list()` is shared with bands, venues and others, which must not change.
- `app/js/main.js`: the tick box in `settingsPage()`, under Appearance.
- `app/index.html`: a dollar icon. The people icon, `i-friends`, is already there.
- `app/style.css`: the icons' size, spacing and alignment.
- `README.md` and `CHANGELOG.md`: mention the setting.

## Risks

- **Less room for names.** The icons take about 50 pixels of each row, and keeping them lined up reserves room for the number of bands on every row. Long names wrap sooner on narrow phones. AC7 checks this, and it only affects people who turn the setting on.
- **A missing icon can be misread** as "went alone" or "free". The line under the setting says what each icon means.

## Open questions

None.

## History

- 2026-12-30: Drafted from Andy's request. A throwaway copy of the app was used to make a picture of it. No app code has changed.
- 2026-12-30: Approved by Andy.
- 2026-12-30: Built and verified. See the [test report](../test-reports/REQ-008.md). AC10 is for Andy to check on the phone.
