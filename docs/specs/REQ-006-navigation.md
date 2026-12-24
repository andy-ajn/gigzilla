---
id: REQ-006
title: A top menu, five tabs, and Settings instead of More
status: verified
created: 2026-12-24
approved: 2026-12-24
release:
issue:
---

# REQ-006: A top menu, five tabs, and Settings instead of More

## Problem

The bottom bar has nine text links in two rows and is crowded. Stats is easy to miss there, and T-shirts is tucked away under More. More mixes things to look up with settings, and the top bar shows only the app's name.

## Outcome

Every main page, T-shirts and Stats included, is in one menu at the top. Five of them are also one tap away at the bottom. The app's icon and name are always in view, and settings have their own page behind a cog.

## How it should work

**[Andy]** marks his requests and his choice of layout B on 24 December 2026, made from the [mockups](https://claude.ai/artifact/7wpqJMcQeibh2bLpfgRUUs) (private to him). **Everything else is a proposal, which he accepts by approving this spec.** Earlier specs still apply, except where they describe the bottom bar, the top bar or More.

### Top bar

- On every screen, from left to right: the app icon with the name Gigzilla **[Andy]**, then Search, Settings (a cog **[Andy]**) and Menu (three lines **[Andy]**).
- Tapping the icon or name opens Home.
- A back arrow sits left of the icon, except on Settings and the ten pages in the menu.
- The bar stays in view when you scroll. The search box on pages that have one stays under it, as now.

### Menu

- It drops down from the top over the page, which dims behind it. **[Andy]**
- It lists ten pages in three groups, each with an icon: Home, Gigs, Upcoming, Calendar; Bands, Venues, Friends, Genres; T-shirts, Stats. **[Andy: T-shirts and Stats in the navigation]** The page you are on is highlighted.
- Choosing a page opens it and closes the menu. Tapping the button again, tapping outside, the Escape key, or the phone's Back also closes it. Back only closes the menu and doesn't leave the page.
- The menu can be opened while filling in a form. Unfinished typing is kept, as it is now when you leave a form.

### Bottom tabs

- One row of five, each with an icon and a label: Home, Gigs, Bands, Friends, Stats. **[Andy]** The page you are on is highlighted. On pages without a tab, none is.
- Venues, Upcoming and Calendar leave the bottom bar and are in the menu.
- **+ Add gig** stays where it is now, just above the bar.

### Settings

- Replaces More. **[Andy]** In order: Appearance; Backup; Spreadsheet; Your records (Data check, Recently deleted, Past imports); This phone (storage, installing, about); Erase everything.
- Everything under More today is kept. Genres and T-shirts move to the menu. The storage, installing and about notes are folded away until tapped.
- Messages that say "from More, then Recently deleted" say Settings instead.
- The old address for More opens Settings.

## Acceptance criteria

**Sample B** is the made-up data in [REQ-002](REQ-002-friends-and-genres.md#acceptance-criteria).

- **AC1** (auto): Given any screen, then the top bar shows the icon, Gigzilla, Search, Settings and Menu. Tapping the icon or the name opens Home. The bar is still in view after scrolling down.
- **AC2** (auto): Given Sample B, then there is no back arrow on Settings or the ten menu pages. A band, gig, friend or genre page and Data check have one, and it returns to the page before.
- **AC3** (auto): Given any page, when I tap Menu, then I see Home, Gigs, Upcoming, Calendar, Bands, Venues, Friends, Genres, T-shirts, Stats in that order, with the current page marked. Tapping each one opens that page and closes the menu.
- **AC4** (auto): Given the menu is open, then tapping the button, tapping outside it, pressing Escape and going Back each close it and leave me on the same page. The page behind can't be tapped or scrolled while the menu is open.
- **AC5** (auto): Given any main page, then the bottom bar is one row of Home, Gigs, Bands, Friends, Stats, each with an icon and label. Tapping each opens its page and marks it. On T-shirts, no tab is marked.
- **AC6** (auto): Given screens 320 and 384 pixels wide, in dark and light mode, then nothing in the top bar, the menu or the tabs is cut off or overlaps, every button there is at least 44 by 44 pixels (the back arrow at least 32 wide), and the page doesn't scroll sideways. On a short screen (384 by 500) the menu scrolls to its last page.
- **AC7** (auto): Given Sample B, then Settings has every action and note More had, except the Genres and T-shirts links. Import, export, backup, restore, colour mode, restoring a deleted gig and erase all still work from there.
- **AC8** (auto): Given a deleted gig or friend, then the messages about restoring it say Settings, then Recently deleted. No screen mentions More as a page. Opening the old address for More shows Settings.
- **AC9** (auto): Given a half-filled gig, when I open the menu and choose another page, then the app offers to continue that gig, with everything I typed.
- **AC10** (auto): Given a keyboard or screen reader, then Search, Settings, Menu and Back have names, Menu says whether it is open, focus moves into the menu when it opens and returns to the button when it closes.
- **AC11** (auto): Given no signal, then the icon, menu, tabs and Settings all work. A backup made before this change restores with every record the same.
- **AC12** (manual): On the Galaxy S24+, the top bar, menu and tabs are easy to read and tap in dark and light mode, and the phone's Back gesture closes the menu.

## Out of scope

- Choosing or reordering the tabs in the app.
- A new logo. The top bar uses the existing icon, with the name as text.
- Changes to what T-shirts, Stats or any other page shows.

## Constraints

- **Devices and offline:** as in REQ-001. No new library. Icons are drawn in the app's own files.
- **No change to the stored data**, backups or the spreadsheet.
- Tests use made-up names only.

## Impact on the code

- `app/index.html`, `app/style.css`: the top bar, the menu, and five tabs in one row. The spacing for Add gig, messages, the page bottom and the `.sticky` buttons is set for a two-row bar.
- `app/js/main.js`: `morePage()` becomes Settings, opening and closing the menu, marking the current page, and when to show the back arrow.
- `app/theme.js`: the phone's status bar colour should match the new top bar.
- `app/js/pages.js`, `app/js/lists.js`, `app/js/forms.js`, `app/js/main.js`: messages that mention More.
- `tests/e2e/`: many tests go through `#/more` or check the nine links. REQ-005's AC1 and AC7 are replaced by this spec's AC5 and AC7.
- `README.md` and `CHANGELOG.md`: say where things now are.

## Risks

- **Back and the menu.** Pages are switched by address, so closing the menu with Back needs care not to leave the page or add extra steps to Back. AC4 checks it in the browser and AC12 on the phone.
- **Venues, Upcoming and Calendar take two taps instead of one.** Home also links to Upcoming and Venues. If one is missed, swapping a tab is a small change.
- **A narrow top bar.** Five items fit at 320 pixels only with tight spacing. AC6 checks it.

## Open questions

None.

## History

- 2026-12-24: Drafted from Andy's choice of layout B. Numbered REQ-006 because the product brief already uses REQ-003 and REQ-004 for later work.
- 2026-12-24: Approved by Andy.
- 2026-12-24: Built.
- 2026-12-24: Verified. See the [test report](../test-reports/REQ-006.md).
