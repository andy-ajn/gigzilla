---
id: REQ-005
title: A Friends area beside Gigs, Venues and Bands
status: verified
created: 2026-12-24
approved: 2026-12-24
release:
issue:
---

# REQ-005: A Friends area beside Gigs, Venues and Bands

## Problem

[REQ-002](REQ-002-friends-and-genres.md) added friends, but their page is tucked away under More. It also has no search box or filters, which Bands and Venues have. Andy wants friends to have their own area, like Gigs, Venues and Bands.

## Outcome

Friends is one tap away from anywhere in the app, and its list can be searched and filtered the way Bands and Venues can.

## How it should work

**[Andy]** marks his request of 24 December 2026. **Everything else is a proposal, which he accepts by approving this spec.** REQ-001's and REQ-002's rules still apply, except that Friends is no longer listed under More.

- **Its own link in the bottom bar. [Andy]** The top row becomes Home, Bands, Gigs, Venues, Friends. The bottom row becomes Upcoming, Calendar, Stats, More. The bar stays the same height.
- **The list** keeps its order: most past gigs together first, then A to Z. Under each name is the date you were last at a gig together and how many upcoming gigs you share.
- **Find a friend** searches the list as you type.
- **Filters** are the same five as on Bands and Venues (year, type, city, genre and band role), and a choice carries over between pages as it does now. A friend matches if they were at a gig where at least one band fits all the filters. The gig count and the "last together" date then cover only the matching gigs. The upcoming count ignores filters.
- **Friends with no past gigs** show 0 when no filter is on, so a new friend can be found. A filter hides them.
- **Home** gets a friends tile that opens the area. It counts friends you've been to at least one matching past gig with. It only appears once there is someone on the friends list.
- **More** no longer lists Friends. Genres stays there.
- **Add a friend** and **Look up friends together** stay on the Friends page. Each friend's own page is unchanged.

## Acceptance criteria

Today is **23 December 2026**. **Sample B** is the made-up data in [REQ-002](REQ-002-friends-and-genres.md#acceptance-criteria). Here it also has a new friend, Jordan, who is on no gigs.

- **AC1** (auto): Given any main page, then the bottom bar's top row is Home, Bands, Gigs, Venues, Friends and its bottom row is Upcoming, Calendar, Stats, More. Tapping Friends opens the Friends page and marks Friends as the current page. On screens 320 and 384 pixels wide, no label is cut off or overlaps another, and the bar is as tall as before.
- **AC2** (auto): Given Sample B, when I open Friends, then I see Alex with 3, "Last together 19 Jan 2020" and "1 upcoming", then Sam with 3 and "Last together 2 Jul 2022", then Jordan with 0.
- **AC3** (auto): Given Sample B, when I type "jo" in Find a friend, then only Jordan is listed. Typing "zz" lists nobody and says 0 results. Leaving the page and coming back shows everyone.
- **AC4** (auto): Given Sample B, then each filter alone gives the list below. Clearing it brings back all three friends.

| Filter | Friends listed |
| --- | --- |
| Year 2019 | Alex 1 |
| Year 2020 | Alex 2, Sam 2 |
| Year 2022 | Sam 1 |
| City Sydney | Sam 1 |
| Genre Thrash metal | Alex 2, Sam 1 |

- **AC5** (auto): Given Sample B, then Home has a friends tile showing 2, and tapping it opens Friends. With the year set to 2019 on Home, the tile shows 1, and opening Friends keeps that filter and lists only Alex. With nobody on the friends list, Home has the same seven tiles as before.
- **AC6** (auto): Given an app with nobody on the friends list, when I open Friends, then it says nobody is there yet and offers Add a friend, with no filters shown. After I add Alex, Alex is listed with 0.
- **AC7** (auto): Given Sample B, then More doesn't list Friends and still lists Genres. Add a friend, Look up friends together, opening a friend, renaming and deleting all still work from the Friends area. A deleted friend is not in the list, the search or the Home tile.
- **AC8** (auto): Given Sample B with no signal, then the Friends area works in full. A backup and a spreadsheet export made before this change open with every friend and gig the same.
- **AC9** (manual): On the Galaxy S24+, the nine links in the bottom bar are easy to read and tap in dark and light mode.

## Out of scope

- A separate Genres link in the bottom bar.
- A friend filter on Gigs, Bands and Venues. A friend's page already shows the bands and gigs you've shared.
- Photos, contact details or notes for friends.
- Changing the order of the existing links.

## Constraints

- **Devices and offline:** as in REQ-001. No new library.
- **No change to the stored data**, backups or the spreadsheet.
- Tests use made-up names only.

## Impact on the code

- `app/index.html`, `app/style.css`: the ninth link, and a bar with 5 links above 4 instead of 4 above 4.
- `app/js/lists.js`: `friends()` gets the search box, the filters and the "last together" line.
- `app/js/pages.js`: share the filter bar and filtered rows with `lists.js`, add `friends` to `SEARCHABLE`, and add the Home tile. The tile layout in `style.css` is set for seven, so eight needs its own rule.
- `app/js/main.js`: take Friends out of the More list.
- `README.md` and `CHANGELOG.md`: say where Friends now is.

## Risks

- **Nine links in the bar.** Each link in the top row gets narrower, about 77 pixels instead of 96 on the S24+. AC1 checks that nothing is cut off, and AC9 checks it on the phone.
- **Filters are shared.** A year chosen on Bands also narrows Friends. This is how the other pages work, but it could look as if a friend has vanished. The chosen filter is highlighted and has a Clear button.

## Open questions

None.

## History

- 2026-12-24: Drafted. Numbered REQ-005 because the product brief already uses REQ-003 and REQ-004 for later work.
- 2026-12-24: Approved by Andy.
- 2026-12-24: Built and verified. All auto criteria pass. AC9 is for Andy to check on the phone.
