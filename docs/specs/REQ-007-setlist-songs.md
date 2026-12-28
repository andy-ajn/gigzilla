---
id: REQ-007
title: Exact setlist lookup, and songs you have heard
status: draft
created: 2026-12-28
approved:
release:
issue:
---

# REQ-007: Exact setlist lookup, and songs you have heard

## Problem

**Find setlist** searches setlist.fm for the band and the year only, so Andy has to hunt through a whole tour for the right night. The songs have to be typed in on the edit screen. Once they are there, Search only says which gigs mention the words, not which songs he has heard, by whom, or how often.

## Outcome

Find setlist opens on the right night. The songs can be pasted in from there in one go, without retyping. Searching for a song shows every time Andy has heard it, and who played it.

## How it should work

**[Andy]** marks what he asked for on 28 December 2026. **Everything else is a proposal, which he accepts by approving this spec.** Earlier specs still apply, except where "Changes to earlier specs" says otherwise.

### Find the exact setlist

- **Find setlist** searches setlist.fm for the band and the exact date. **[Andy: artist and date]**
- **The venue is left out of the search.** Andy asked for it "if possible". It is possible, but setlist.fm finds nothing at all if its name for the venue differs from yours. A band and a date nearly always give one or two results, each showing its venue, so the right one is easy to pick. See "What was checked".
- As now, nothing is sent until you tap, and only past gigs have the button.

### Add the songs

- The gig's page has **Add setlist** beside Find setlist, in place of Add link. It opens one box with two parts: **Songs**, one on each line, and **Link**. Either can be left empty. Once something is saved, the button is **Change setlist**.
- **Paste button.** **[Andy]** On the setlist.fm page, press and hold to select the songs, and tap Copy. Back in Gigzilla, tap **Add setlist**, then **Paste**. The songs go in already tidied, for you to check and fix. Nothing is saved until you tap **Save**.
  - Gigzilla can't put a copy button on setlist.fm's own page, because that is another website. Copying there uses the phone's own Copy.
  - The first time, Chrome asks whether Gigzilla may read what you copied. An iPhone shows its own small Paste bubble each time. If the phone says no, the box says to press and hold in Songs and paste there instead.
  - What you copied is read only when you tap Paste, and never leaves the phone.
  - If you copied a web link, it goes into Link instead of Songs.
  - If Songs already has something in it, Paste replaces it and offers **Undo**.
- **Tidy up** does the same cleaning for songs pasted by hand. A setlist you type yourself stays as typed unless you tap it.
- Tidying:
  - removes numbering, blank lines and the page's own words, such as "Play Video";
  - puts a cover note on the song's own line, as in "Paper Moon (Night Ferry cover)", and removes other notes in brackets that are on a line of their own;
  - leaves out music played from tape, such as an intro, because the band didn't play it;
  - keeps headings such as "Encore:";
  - if the whole page was pasted, keeps only the song list.
- The songs are kept in the setlist each band at a gig already has. There is no second copy, and setlists already typed in count straight away.

### Search for songs

- Search gains a **Songs** section. **[Andy]** Each result shows the song, who played it, and how many times you have heard it.
- Tapping one opens the song's page: every time you heard it, newest first, with the date, band and place. Each line opens that gig.
- Each line of a setlist is one song, except headings ending in a colon. Numbering at the start and a cover note at the end are ignored when matching, and so are capitals, accents and the kind of apostrophe. "1979" and "99 Red Balloons" keep their numbers.
- The same title by two bands is one song page, which shows who played it each time. Two different songs with the same title therefore share a page.
- A song played twice in one set counts once for that gig.
- As elsewhere, a gig counts from the day after. Home's filters apply to the results, as they do for bands.
- Songs on a gig's page can be tapped to open the song's page.
- A gig that only matches because of a song is listed under Songs, not again under Dates and notes.

## Why the app can't fetch the songs by itself

setlist.fm has a free service for apps, and it can search by artist, date and venue. Its [terms](https://www.setlist.fm/help/api-terms) rule it out for a diary that keeps the songs:

- Apps may not keep copies of the data, except "for short periods". Gigzilla would have to store the songs for good, to search them and to work offline.
- The access key may not be shared with anyone. Gigzilla has no server, so a key inside it would be public.

Whether a web page may contact the service at all was not tested, because the terms settle it. If setlist.fm gave Andy written permission to keep the songs, that would change the advice.

MusicBrainz, which the app already uses for genres, can hold setlists too. In a small check on 28 December 2026 it listed very few Australian gigs, and none of the 5 events it returned had a setlist.

## What was checked

On 28 December 2026, setlist.fm's search was tried for one well-known concert (some answers were stored copies):

| Search | Results |
| --- | --- |
| Band and date, as 2025-11-15 | 2: the right one, and a tribute band |
| Band, venue and date | 1: the right one |
| Band, the venue's former name, and date | 1: the right one |
| Band, a wrong venue, and date | None |
| Band and date, as 15 November 2025 | None, so the date must be written year first |

## Acceptance criteria

Today is **28 December 2026**. **Sample D** is made-up data with three past gigs and one upcoming:

| Date | Venue | Band | Setlist |
| --- | --- | --- | --- |
| 18 January 2020 | Tin Shed | Night Ferry | Paper Moon / Harbour Lights / Encore: / 1979 |
| 4 March 2023 | Tin Shed | Night Ferry | 1. paper moon / 2. Slow Tide / 3. Paper Moon |
| 4 March 2023 | Tin Shed | Velvet Harbour | Paper Moon (Night Ferry cover) |
| 9 May 2024 | Old Mill | Velvet Harbour | (none) |
| 1 February 2027 | Old Mill | Night Ferry | Paper Moon |

**Find**

- **AC1** (auto): Given the 18 January 2020 gig, with its setlist and link removed, when I tap Find setlist for Night Ferry, then a setlist.fm search for "Night Ferry 2020-01-18" opens in a new tab. No request is made before the tap. Band names with `&`, `/`, `+` and accents arrive intact.

**Add**

- **AC2** (auto): Given a band with no setlist, when I paste three songs and a link under Add setlist and save, then both show under that band only, and are still there after a restart, on the edit screen too.
- **AC3** (auto): Given pasted text with numbering, blank lines, "Play Video" lines, a cover note on its own line, a tape intro and "Encore:", when I tap Tidy up, then the box holds only the songs in order, with the cover note on its song's line, the heading kept, and the tape intro gone. Nothing is saved until I tap Save. Cancel changes nothing. The Paste button gives the same result from the same text in one tap.
- **AC4** (auto): Given a whole setlist page is pasted, when I tap Tidy up, then only the song list is left. Given text with no recognisable song list, the text is left as it was and a message says so.
- **AC5** (auto): Given a setlist typed by hand, when I save without tapping Tidy up, then it is kept exactly as typed.
- **AC6** (auto): A `javascript:` link, or a setlist over 10,000 characters, is refused with a reason, and what I typed is still in the box.

**Search**

- **AC7** (auto): Given Sample D, when I search "paper", then Songs shows Paper Moon once, by Night Ferry and Velvet Harbour, heard 3 times. Its page lists 3 lines, newest first, and each opens its gig. The 2027 gig is not counted.
- **AC8** (auto): Given Sample D, then "1979" is found as a song, "Encore" is not, and Paper Moon at the 4 March 2023 gig counts once for Night Ferry even though it was played twice.
- **AC9** (auto): Given a filter for 2020 is on, when I search "paper", then Paper Moon shows 1 time.
- **AC10** (auto): Given a song called `<b>Loud</b>`, then it shows exactly as typed in the results, on its page and on the gig, and nothing runs. A song page address that no longer matches says "Not found".
- **AC11** (auto): Given 1,000 gigs with 20 songs each, then search results appear within 300 milliseconds on the test machine.

**Older data and offline**

- **AC12** (auto): Given records, a backup, a shared gig link and an export from the REQ-004 version, then all open unchanged, and songs in their setlists can be searched. Backups, links and exports made by this version have the same format as before.
- **AC13** (auto): Given no signal, then adding, tidying and searching songs all work, and none of them makes a request.

**On the phone**

- **AC14** (manual): On the Galaxy S24+, find a real setlist, copy the songs in Chrome, and use Add setlist, then Paste. The songs come out clean.

**The Paste button**

- **AC15** (auto): Given a copied web link, when I tap Paste, then it goes into Link and Songs is unchanged. Given Songs already has text, when I paste songs, then they replace it, and Undo puts it back.
- **AC16** (auto): Given the phone refuses to share what was copied, or nothing was copied, when I tap Paste, then a message says what to do and nothing I typed is lost. What was copied is never read before the tap.

## Changes to earlier specs

| Before | Now |
| --- | --- |
| REQ-004: Find setlist sends the band and year | It sends the band and the date |
| REQ-004: Add link is on the gig's page | Add setlist, which holds the songs and the link |
| REQ-003: a setlist match is listed under Dates and notes | It is listed under Songs |

## Out of scope

- Fetching songs automatically, for the reasons above.
- A list of every song heard, and song numbers in Stats. Both would be easy to add later.
- Joining two spellings of a song, or renaming a song everywhere.
- Adding setlists to setlist.fm.

## Constraints

- As in REQ-001: offline, no server, no tracking, no new library, and only features Safari on iPhone also has.
- No new data version. Songs are worked out from the setlist text.

## Impact on the code

- New `core/songs.js`: tidying pasted text, and reading songs from a setlist.
- `sharing.js`: `searchFor`, `setlistTools` and `editLink`. `pages.js`: `search`, `bandList` and a song page. `core/views.js`: `search`. `main.js`: the song page's address, and the About wording.
- `README.md` and the About wording must say that Find setlist sends the band name and date.

## Risks

- **setlist.fm's page could change**, or a phone could copy it differently. Tidy up might then leave stray lines. You see the result before saving, and AC14 checks a real one.
- **setlist.fm's [site terms](https://www.setlist.fm/help/terms) are strict.** They limit copying its content, and say to link only to its home page. The links have been in Gigzilla since REQ-003. Pasting songs into a private diary is Andy's own choice, and the app never collects them itself.
- **A date can be wrong**, such as a show that ended after midnight. The search then finds nothing, and the date can be changed on setlist.fm's page.

## Open questions

- None. The choices above are proposals that Andy accepts, or changes, when he approves.

## History

- 2026-12-28: Drafted from Andy's request.
- 2026-12-29: Andy asked for a button to copy and paste the setlist once found. Added the Paste button, AC15 and AC16.
