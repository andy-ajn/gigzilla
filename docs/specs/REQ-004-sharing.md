---
id: REQ-004
title: Sharing with friends, and quicker setlist links
status: verified
created: 2026-12-26
approved: 2026-12-26
release:
issue:
---

# REQ-004: Sharing with friends, and quicker setlist links

## Problem

Friends who were at the same gig have to type it in again, and there is no way to see which gigs two people have in common or to show anyone a summary of a year. Setlist links already work, but you have to leave the app, find the setlist yourself, and paste the link into the edit screen.

## Outcome

Andy can send a gig to a friend, who adds it with a tap. He can load a friend's file to see the gigs they were both at and add the rest, with who went and the ticket price, and share a picture of a gig or a year. A friend can set up their own empty copy. Finding and linking a setlist takes a few taps from the gig's page.

## How it should work

**[Andy]** marks his decisions, from the [product brief](../product-brief.md) and his request on 26 December 2026. **Everything else is a proposal, which he accepts by approving this spec.** Earlier specs still apply.

There is no account and no server. **[Andy]** Nothing leaves the phone until you tap Share or Save, or open a link.

### Send a gig

- A gig's page has a **Share** button. It opens a page showing exactly what will be sent.
- **Always sent:** date, venue or festival, city, type, and the bands with their stage, headliner and international marks, and setlist link.
- **Left out unless you tick them:** ratings, notes, ticket price, who came, and typed setlists. The ticks start empty every time. Photos and T-shirts are never sent.
- You can add your name, so the friend sees who it's from. The app remembers it on this phone.
- **Share link** opens the phone's own share list, such as WhatsApp or Messages. **Copy link** is there too.
- The gig is packed inside the link itself, after a `#`. Browsers don't send that part to the website, so GitHub never receives it. Anyone who has the link can read it, and the page says so.
- If ticked extras make the link too long to send reliably (over 8,000 characters), the app says which to untick.

### Receive a gig

- Opening the link shows a preview, with who it's from. Nothing is saved until you tap **Add to my gigs**.
- Bands, venues and other names match ones you already have. A name that looks like one of yours gets the usual question.
- A gig with the same date and place as one you have is not added again. The app says so and links to yours. The same goes for opening the link twice.
- The sender's ratings, price, notes and list of friends are shown but not saved, because yours are your own. Typed setlists and setlist links are saved.
- If the sender gave a name, a tick box offers to add them to Who came. It starts unticked.
- **iPhone:** a link always opens in Safari, which can't see the records in the installed app. So the preview there has **Copy for the app**, and the Sharing page in the app has **Paste a link**. On Android, the link normally opens in the installed app, and pasting works too.

### Compare histories

- A new **Sharing** page, in the menu, has **Make a file for a friend**. It holds past gigs only, each with what a gig link always holds, plus the **ticket price** and **who came** **[Andy, 29 December]**. It never holds notes, ratings, photos or typed setlists. It is not a backup.
- **[Andy, 29 December]** The file needs your name, which is added to the people who went on every gig in it. You type it once, not once per gig, and the app remembers it. The page says that prices and people are in the file.
- **Load a friend's file** **[Andy]** shows: how many gigs you were both at, listed newest first; bands you have both seen; and gigs they went to that you didn't.
- Two gigs match when the date is the same and the venue or festival has the same name. If only the place name differs, they still match when at least one band is the same.
- Loading a file changes nothing in your records by itself, and the app doesn't keep it. Load it again to see it again.

### Add gigs from a friend's file

**[Andy, 29 December]** A friend can import the file and get the gigs, the price and the people who went. The details below are proposals.

- After loading a file, **Add gigs from this file** lists every gig in it that you don't have. **[Andy, 29 December]** Once you say which person is you, only the gigs you're listed on are ticked. All the ticked gigs come first, including those already in your diary that can be updated. The rest come after them, unticked, and you can tick any you were at. If you aren't listed, no new gig starts ticked. Nothing is saved until you tap the button at the bottom.
- The app asks which person in the file is you, and leaves you off Who came. If the name you typed under Sharing is in the file, it is already chosen.
- A gig you already have isn't added again. If yours has no price, it gets theirs, and people missing from yours are added. A price or person you entered is never replaced or removed. These can be unticked too.
- A name one letter away from one of yours is shown under Did you mean…?, and stays separate unless you choose yours. Someone in Recently deleted comes back if you add a gig with them, and the page says so.
- A file made before this change can still be compared, but its gigs can't be added, because it doesn't say which places are festivals, or hold prices or people. The page says to ask for a new one. An older app refuses a new file and says to update.

### Picture summary

- **Share a picture** is on a gig's page and on a year's page. **[Andy: a gig or a year]**
- A gig's picture shows the place, date, city and bands. You can choose one of its Concert photos as the background. It starts with none.
- A year's picture shows the number of gigs, bands and venues, the bands seen most, and the top genres.
- Pictures are 1,080 by 1,920 pixels, which fits a phone screen. They never show notes, prices or friends' names. A tick box adds your rating to a gig's picture.
- You see it before you share or save it. It is made on the phone, and works without a signal.

### A friend's own copy

- The Sharing page has **Invite a friend**, which shares the app's address. Their copy starts empty, with none of your data.
- Settings already explains installing on Android and iPhone. The Sharing page links to it.

### Setlist links

Ticket price, typed setlists and setlist links already exist (REQ-003). This adds the missing steps, on the gig's own page:

- Each band at a past gig that has no link gets **Find setlist**. It opens a setlist.fm search for that band and year in the browser. Only the band name and year are sent, and only when you tap.
- **Add link** is beside it. Paste the link there without opening the edit screen. An existing link can be changed or removed there too.
- The app doesn't fetch the songs.

## Acceptance criteria

Today is **23 December 2026**. **Sample C** is the made-up data in [REQ-003](REQ-003-notes-ratings-photos.md#acceptance-criteria).

**Send and receive**

- **AC1** (auto): Given the 18 January 2020 gig in Sample C, when I share it without ticking anything and open the link in an empty app, then the preview shows its place, date and three bands. Adding it gives the same gig, bands, stages and headliners. The unpacked link holds no rating, note, price, friend or typed setlist.
- **AC2** (auto): Given each extra is ticked in turn, then only that extra is in the link and the preview. After adding, the friend's gig has no rating, price, notes or friends from the sender, but does have a sent setlist. Leaving and reopening Share shows every tick empty.
- **AC3** (auto): Given a link has been added, when I open it again, then it says I already have the gig, and there is still one. The same happens when I typed in that gig myself earlier. Closing a preview saves nothing.
- **AC4** (auto): Given I have "Velvet Harbour", when a link has "velvet harbour" it uses mine, and when it has "Velvet Harbor" it asks which I mean.
- **AC5** (auto): Given a link that is cut short, altered, made by a newer version, or contains HTML or a `javascript:` setlist link, then nothing runs, nothing is saved, and a message says what is wrong or the text shows exactly as typed.
- **AC6** (auto): Given a copied link, when I paste it under Paste a link, then I see the same preview. Something that isn't a Gigzilla link is refused with a reason.
- **AC7** (auto): Given a festival with 40 bands and nothing ticked, then the link is under 8,000 characters. When extras push it over, it isn't shared and the message names what to untick.
- **AC8** (auto): Given the installed app has no signal, when I open or paste a link, then the preview and adding both work. During sending and receiving, the app makes no request that contains any part of the gig.

**Compare**

- **AC9** (auto): Given a file made from Sample C, then it holds past gigs only, and no note, rating, photo or typed setlist. *(Changed 29 December: price and friends are now included, see AC21.)*
- **AC10** (auto): Given a friend's file with two gigs matching mine by date and place, one matching by date and band with the venue spelt differently, one on the same date elsewhere with other bands, and one on another date, then it shows 3 shared gigs and 2 that only they went to. My records and backup status are unchanged.
- **AC11** (auto): Given a spreadsheet, a backup or a damaged file is chosen, then it is refused with a reason and nothing changes.

**Add gigs from a friend's file**

- **AC21** (auto): Given no name, or one with a comma, then the file can't be made and the page says why. Given a name, then every gig in the file has its price, its people and that name, once.
- **AC22** (auto): Given an app with none of the gigs, when I add them from the file and say which person is me, then each has the same date, place, bands and price, and the same people, plus the sender and without me.
- **AC23** (auto): Given I say which person is me, then only the new gigs I'm listed on are ticked. If I'm not listed, none are. I can tick or untick any, and only ticked ones are added. The ticked ones are shown first. Loading the file again offers the rest.
- **AC24** (auto): Given I already have a gig from the file, then it isn't added twice. It gets a price only if it had none, and any missing people. Nothing I entered changes.
- **AC25** (auto): Given people are named and I haven't said which is me, when I tap Add, then nothing is saved and the page asks.
- **AC26** (auto): Given a look-alike name, then the page asks and my choice is used. Given someone in Recently deleted, then the page says they would come back.
- **AC27** (auto): Given a file from before this change, then it still compares, and the page says why its gigs can't be added.
- **AC28** (auto): Given a file with an impossible date, a negative price or damaged people, then it is refused and nothing changes.

**Pictures**

- **AC12** (auto): Given Sample C, when I make a picture for a gig and for 2020, then each is a 1,080 by 1,920 PNG whose numbers match the app, made without a signal. A 40-band gig and very long names stay inside the edges, ending in "and N more" where needed. No note, price or friend is passed to the drawing.
- **AC13** (auto): Given a gig with photos, then no photo is used until I choose one, and only Concert photos are offered.

**Setlists and set-up**

- **AC14** (auto): Given a past gig, when I tap Find setlist for Night Ferry, then a setlist.fm search for that band and year opens in a new tab. No request is made before the tap. Upcoming gigs don't show it.
- **AC15** (auto): Given a band with no link, when I paste one under Add link, then it shows on the gig after a restart, and the edit screen has it too. A `javascript:` link is refused.
- **AC16** (auto): Given the invited address is opened in a new browser, then the app starts empty.
- **AC17** (auto): Given records and backups from the REQ-003 version, then all still open unchanged. A backup made after adding a shared gig restores it.

**On the phones**

- **AC18** (manual): On the Galaxy S24+, share a gig to WhatsApp or Messages, open it from there, and add it. Share a year's picture to another app.
- **AC19** (manual): On a friend's iPhone, install the app, check that it is empty, then copy a shared link from Safari and paste it into the app.
- **AC20** (manual): On the S24+, make a file for a friend, send it, and load a friend's file.

## Out of scope

- Live syncing, accounts, or a list of what you have sent.
- Choosing which gigs go into a friend's file.
- Sending photos inside a gig link.
- Fetching songs from setlist.fm, which needs a key and a server.

## Constraints

- As in REQ-001: offline, no server, no tracking, and only features Safari on iPhone also has. No new library.
- Chrome shares only certain kinds of file. The friend's file therefore ends in `.txt`, and pictures are PNG ([list of kinds](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)).
- Sharing must start straight from a tap, so files and pictures are prepared before the button is offered.

## Impact on the code

- New `core/share.js` (packing and reading links and friend files), `core/compare.js`, and screens for sharing and pictures.
- `main.js`: a page for incoming links. A bad address already falls back safely, but this one must not leave the gig's contents in the browsing history longer than needed.
- `pages.js`: Share, Share a picture, Find setlist and Add link. `index.html`: Sharing in the menu.
- `core/model.js`: adding a received gig through `saveGig`, so its look-alike rules apply. No new data version is expected.
- `README.md`, `CHANGELOG.md`, and a decision record for the link format.

## Risks

- **Links are readable by anyone who has them.** The share page shows what is included, and private extras start unticked.
- **A friend's file names other people and what you paid.** The page says so beside the button.
- **Received data comes from outside.** It must be checked and shown as plain text, like an imported file.
- **iPhone needs the copy and paste step**, because [installed apps there don't share storage with Safari or open links](https://firt.dev/notes/pwa-ios/). AC19 checks that it is clear enough.
- **Some messaging apps may break long links.** The 8,000 limit is a cautious guess, checked by AC18.
- **setlist.fm could change its search address.** The button would then open the wrong page, but nothing in the app would break.

## Open questions

- None. The choices above are proposals that Andy accepts, or changes, when he approves.

## History

- 2026-12-26: Drafted from the product brief and Andy's request.
- 2026-12-26: Approved by Andy, all parts.
- 2026-12-26: Built. The link format is in [decision 0007](../decisions/0007-sharing-links.md).
- 2026-12-26: Verified. See the [test report](../test-reports/REQ-004.md). AC18 to AC20 are for Andy to check on the phones.
- 2026-12-29: Andy asked for the ticket price and the people who went in a friend's file, with the sender's name on every gig, so that it can be imported. Added AC21 to AC28 and changed AC9. The proposals in that section are for Andy to accept or change in the pull request.
- 2026-12-29: Built and tested. See the [test report](../test-reports/REQ-004.md).
- 2026-12-29: Andy asked for only the gigs the reader is listed on to start ticked. Changed AC23. What happens when they aren't listed is a proposal.
