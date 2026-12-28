# Product brief: Gigzilla

Drafted 23 December 2026 from the interview with Andy. The app is called **Gigzilla** **[Andy]**; "the app" below means Gigzilla. **[Andy]** marks his decision. **[proposal]** marks a suggestion he has not approved.

## Purpose

Gig Log lets Andy browse a concert spreadsheet, but he can't change anything in it. The app will be the master copy of his concert history: add and edit on the phone, at the gig if he likes. The spreadsheet becomes a way in and a way out. **[Andy]** Gig Log stays as it is, and the app gets its own repo and link. **[Andy]**

## App type: an installable web app [Andy, accepted with REQ-001]

This is a web page that installs to the home screen, opens full screen and works offline. Andy asked for a recommendation. The reasons:

- Friends will run their own copy, and some have iPhones. One web app covers both kinds of phone.
- It is free to publish on GitHub Pages, with no app store and no server.
- It can do what the four releases need: store records and photos on the phone, use the camera, and read and write files.
- Gig Log already works this way, so its proven rules can be reused.

**What it costs**

- Records live in the browser's storage. Clearing that site's data in Chrome deletes them, so the backup file matters.
- The app can't back itself up unattended, or remind you while it is closed. Reminders appear when you open it.
- On GitHub Pages it shares a storage area with Gig Log. REQ-001 covers keeping them apart.

**What would change the advice:** wanting automatic backups, phone notifications, videos, or a photo collection too big for browser storage. Any of those points to a native Android app, meaning one written just for Android. iPhone friends would then need a second app.

## What the app stores

These records are designed in from the first release, even where the screens come later. Each has a **stable id**: a hidden, permanent code, unique across phones. Names can then change without breaking links.

| Record | In plain words |
| --- | --- |
| **Gig** | One outing: one day at one venue, or one day at one festival. Holds date, venue or festival, city and type, notes, rating and ticket price. |
| **Set** | One band playing at one gig. Holds headliner, international, T-shirt, notes, the stage at a festival, an optional rating, and a setlist or a link to one. |
| **Band** | One record per band, however often you've seen it. Holds the name and past spellings. Later: genre, which belongs to the band, not the gig. |
| **Venue** | A room or a festival stage, with past spellings. |
| **Festival** | The name across all years, plus the festival T-shirts you own by year. |
| **Friend** | A kept list. Each gig links to any number of friends. |
| **Photo** | Belongs to a gig. Marked as concert, poster or ticket stub. |

## The four releases

The split and order are a **[proposal]**. The contents are Andy's choices unless marked.

### REQ-001: Add and edit gigs
**Scope:** add, edit and delete gigs and their bands; import and export the spreadsheet; backup, restore and reminders; offline; Gig Log's browsing, search, stats, calendar and upcoming.
**Decisions carried [Andy]:** the app is the master copy; the spreadsheet is the first import and can be exported; edits made in an exported spreadsheet can be brought back; a gig is one outing, so each festival day counts; the backup is a file he saves himself, with reminders; no account or server.
**Example checks** (the full list is in the [spec](specs/REQ-001-add-edit-gigs.md))
- With the phone in flight mode, add a gig with two bands. It is still there after a restart.
- Import the spreadsheet. The totals match Gig Log's.
- Fix a gig, then import the same spreadsheet again. The fix is still there.
- Export, change a note in Excel, and import the file. The app shows the change and applies it once confirmed.
- Restore a backup on an empty phone. Everything comes back.

### REQ-002: Friends and genres
**Scope:** a friends list; who was at each gig; genre on each band; lookups and stats for both.
**Decisions carried [Andy]:** friends come from a kept list; the app suggests genres from a free online music database, and he accepts or changes each one.
**Example checks**
- Alex is on gigs A, B and C. Sam is on B, C and D. Choosing **Alex and Sam** shows exactly B and C.
- Choosing **Alex or Sam** shows A, B, C and D. [proposal]
- Renaming a friend updates every gig they were at.
- A suggested genre is not saved until Andy accepts it.
- Genre lookup stops when the signal drops, and later carries on where it left off.
- Changing a band's genre changes it at every gig that band played.

**Note:** the database allows about one request a second. About 800 bands means at least 14 minutes, so it has to run in the background in batches.

### REQ-003: Notes, ratings and photos
**Scope:** quick notes during a gig; a rating for the gig and an optional one for each set; photos from the camera or gallery; ticket price; setlist or setlist link.
**Decisions carried [Andy]:** photos only, videos stay in the gallery; rate both the gig and each band; price and setlist are optional; no tour name or seat field. Putting price and setlist in this release is a [proposal].
**Example checks**
- With no signal, add a note to tonight's gig in two taps from opening the app. [proposal: "two taps"]
- Rate the gig and only one of its three bands. The other two show as not rated, not as zero.
- Attach a photo and mark it as a ticket stub. It opens in flight mode.
- Restore a backup on another phone. The photos come back too.
- If storage is full, the photo is refused with a clear message and the gig is unharmed.

### REQ-004: Sharing
**Scope:** friends run their own copy; send one gig; compare histories; a picture summary of a gig or a year.
**Decisions carried [Andy]:** all four of those. Comparing works by loading a friend's file. No server.
**Example checks**
- Send a gig with three bands. The friend adds it without retyping, and it appears once even if opened twice.
- Private notes, price and the friends list are left out unless you tick them. [proposal]
- Load a friend's file. It shows the gigs you were both at, matched by date and place, and changes nothing in your own records until you choose gigs to add from it. *(Andy, 29 December 2026)*
- Save a picture of your 2026 that fits a phone screen and shares to another app.
- A friend sets up their own copy on an iPhone and sees none of Andy's data.

## Not planned

Videos; accounts, servers or live syncing between phones; tour names and seats; ticket buying; app store listing; changes to Gig Log.
