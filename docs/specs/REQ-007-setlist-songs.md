---
id: REQ-007
title: Exact setlist lookup, and songs you have heard
status: verified
created: 2026-12-28
approved: 2026-12-29
release:
issue:
---

# REQ-007: Exact setlist lookup, and songs you have heard

## Problem

**Find setlist** searches setlist.fm for the band and the year only, so Andy has to hunt through a whole tour for the right night. The songs have to be typed in on the edit screen. Once they are there, Search only says which gigs mention the words, not which songs he has heard, by whom, or how often.

## Outcome

Find setlist opens on the right night. The songs can be pasted in from there in one go, without retyping. Once setlist.fm agrees, one tap fetches them. Searching for a song shows every time Andy has heard it, and who played it.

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

### Get songs: the automatic lookup, switched off for now

**[Andy]** On 29 December 2026 Andy asked for this to be built on the assumption that setlist.fm agrees. **setlist.fm has not agreed yet, so it is off in the published app.** Nothing about it shows on screen, and no request is made. Everything else in this spec works without it.

- With the switch on, a past gig's band with no songs gets **Get songs**. It asks setlist.fm for that band and date, and only when tapped.
- The answer opens the Add setlist box with the songs and link filled in, and the venue setlist.fm gives. You check it, then tap **Save**. Nothing is saved before that.
- **The venue picks the right one. [Andy: "venue, if possible"]** If one result has the band's exact name, it is used. If several do, the one at your venue is used. Otherwise you choose from a list showing the band, venue and city.
- If there is no setlist, no songs yet, no signal, or setlist.fm is busy, a message says which, and nothing changes.
- The setlist.fm link is saved with the songs, and shown on the gig and beside each line of a song's page. setlist.fm asks for this wherever its data appears.
- **A small server holds the access key.** setlist.fm's key must stay secret, and everything in Gigzilla is public. The server passes on one band name and one date, sends back the answer, and keeps nothing. It answers only Gigzilla's own web address. Its code is in `setlist-server/`.
- The switch is the server's address in `app/js/config.js`. Blank means off.

To switch it on: setlist.fm agrees in writing, Andy gets a key and sets up the server, and the address goes into `config.js`. The steps are in [`setlist-server/README.md`](../../setlist-server/README.md).

## Why it needs setlist.fm's agreement

setlist.fm has a free service for apps. Its [terms](https://www.setlist.fm/help/api-terms) don't allow what Gigzilla needs:

- Apps may not keep copies of the data, except "for short periods". Gigzilla has to store the songs for good, to search them and to work offline.
- The access key may not be shared with anyone. That is why the key is on a server.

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

**Get songs**, tested with made-up answers, never the real service

- **AC17** (auto): Given the published build, then Get songs is nowhere, and the page isn't allowed to contact any setlist server. Given a build with a server address, then it may contact that address and no other new one.
- **AC18** (auto): Given one result with the band's name, when I tap Get songs, then the box opens with its songs, headings, cover notes and link, without tape. Nothing is saved until Save. Only the band name and date were sent.
- **AC19** (auto): Given results for two venues, then the one at my venue is used. Given none is at my venue, or only another band's name comes back, then I choose.
- **AC20** (auto): Given no result, a result with no songs, no signal, a busy answer or a broken one, then a message says so and nothing changes.
- **AC21** (auto): The server refuses other websites, bad dates and anything but a lookup. It never sends out the key, and says so plainly if the key is missing or turned down.
- **AC22** (auto): Given songs saved with a setlist.fm link, then the song's page links to that setlist.
- **AC23** (manual): Once setlist.fm has agreed and the server is running, get a real setlist on the Galaxy S24+.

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

- Fetching many setlists at once. Each is one tap, as promised to setlist.fm.
- A list of every song heard, and song numbers in Stats. Both would be easy to add later.
- Joining two spellings of a song, or renaming a song everywhere.
- Adding setlists to setlist.fm.

## Constraints

- As in REQ-001: offline, no tracking, no new library, and only features Safari on iPhone also has.
- Records never go to a server. The setlist server is the one exception to "no server", and only Get songs uses it.
- The real service isn't called, and Get songs stays off, until Andy confirms that setlist.fm has agreed.
- No new data version. Songs are worked out from the setlist text.

## Impact on the code

- New `setlist-server/`, `core/setlistfm.js` and `setlists.js` for Get songs and the Add setlist box. `tools/build.mjs`: the page's security rule includes the server only when there is one.
- New `core/songs.js`: tidying pasted text, and reading songs from a setlist.
- `sharing.js`: `searchFor`, `setlistTools` and `editLink`. `pages.js`: `search`, `bandList` and a song page. `core/views.js`: `search`. `main.js`: the song page's address, and the About wording.
- `README.md` and the About wording must say that Find setlist sends the band name and date.

## Risks

- **setlist.fm's page could change**, or a phone could copy it differently. Tidy up might then leave stray lines. You see the result before saving, and AC14 checks a real one.
- **setlist.fm's [site terms](https://www.setlist.fm/help/terms) are strict.** They limit copying its content, and say to link only to its home page. The links have been in Gigzilla since REQ-003. Pasting songs into a private diary is Andy's own choice.
- **The real service hasn't been tried.** The answers used in tests follow its published description. Small differences may turn up when it is switched on, which AC23 is for.
- **The free key allows a limited number of lookups a day**, shared by everyone who uses the app.
- **A date can be wrong**, such as a show that ended after midnight. The search then finds nothing, and the date can be changed on setlist.fm's page.

## Open questions

- None that hold up the build. Get songs waits for setlist.fm's answer.

## History

- 2026-12-28: Drafted from Andy's request.
- 2026-12-29: Andy asked for a button to copy and paste the setlist once found. Added the Paste button, AC15 and AC16.
- 2026-12-29: Andy asked to assume setlist.fm agrees and to build out the functionality. Taken as approval of this spec, with Get songs added (AC17 to AC23) and switched off until setlist.fm really has agreed.
- 2026-12-29: Built and verified. See the [test report](../test-reports/REQ-007.md) and [decision 0008](../decisions/0008-setlist-server.md). AC14 is for Andy; AC23 waits for setlist.fm.
