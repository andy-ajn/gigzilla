# Changelog

All notable changes to this app are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Add, edit and delete gigs and their bands, with or without a signal. Unfinished typing is kept.
- Suggestions for names you have used before, and a question when a new name looks like an old one.
- Rename a band, venue, festival or place everywhere, or join two that are the same.
- Recently deleted, where gigs, bands and T-shirts can be restored for 30 days.
- Import a Gig Log spreadsheet, with a preview before anything changes.
- Export to a spreadsheet, and bring edits made in that file back into the app.
- Backup and restore, with reminders.
- Gig Log's search, filters, stats, calendar, upcoming, T-shirts and data check. Gigs and headline sets are now counted separately.
- Dark and light modes.
- Friends: say who came to each gig, add a friend to many past gigs at once, and look up the bands and gigs you've seen together.
- A genre for each band, from a list you can edit. Filter by genre, and see gigs, bands and sets for each one, or all metal together.
- Suggest genres: looks bands up on MusicBrainz when you ask, and saves nothing until you accept it, 20 at a time.
- Genre and Friends columns in the exported spreadsheet, which can be edited and brought back.
- Friends has its own area, with a search box, filters and the date you were last at a gig together. Home shows how many friends you've been to gigs with.
- A menu at the top of every screen lists all the main pages, including T-shirts and Stats. The phone's Back closes it.
- Quick notes: on the day of a gig, and until noon the next day, Home has Add note and Add photo buttons for it. Each gig also has its own notes, over as many lines as you like.
- Ratings from half a star to five stars, for a gig and for each band that played. Stats has your top rated bands, and a band's page shows its average.
- Photos for each gig, from the camera or the gallery, marked as Concert, Poster or Ticket stub. The app keeps its own smaller copy, without the place it was taken. Tap one to see it full screen, zoom in, or save a copy.
- Ticket prices in Australian dollars, with the total, the number of bands and the price per band for each year in Stats. It also shows your most expensive and cheapest gigs, the band that costs most on average, the band you've spent the most on, and the best-value gig for international bands.
- A setlist, or a link to one, for each band at a gig.
- Save without photos: a small, quick backup beside the full one. Settings shows how big each will be, and how much space photos use.
- Six more columns in the exported spreadsheet: Gig rating, Band rating, Gig notes, Ticket price, Setlist and Setlist link. They can be edited and brought back.
- Sort Bands and Friends by most gigs or A to Z. Each page remembers your choice.
- Show icons on gig lists, a new setting under Appearance: a people icon for gigs with a friend on them, and a dollar icon for gigs with a ticket price. It is off until you turn it on.
- Share a gig as a link. A friend sees it first, then adds it without typing it in, and only once. Ratings, notes, price, who came and typed setlists are left out unless you tick them.
- Compare histories: load a file from a friend to see the gigs you were both at, the bands you have both seen, and the gigs only they went to.
- A file for a friend now has the ticket price and everyone who came, with your name on every gig. A friend can add the gigs in it to their own diary. The ones they're listed on start ticked, and they can tick others. Gigs they already have only get what's missing.
- Share a picture of a gig or a year, made on the phone.
- A Sharing page in the menu, for pasting a link, swapping files with a friend, and inviting someone to the app.
- Find setlist opens a setlist.fm search for a band on the exact date of the gig.
- Add setlist, on a gig's page, saves the songs and a link without opening the edit screen. Its Paste button takes songs copied from a setlist page and tidies them up.
- Search finds songs. Each song has a page showing every time you heard it, and who played it.
- Get songs, which fetches a setlist in one tap, is built but switched off until setlist.fm agrees to it.

### Changed

- The top bar shows the app's icon and name, with buttons for Search, Settings and the menu.
- Stats starts with genres, gig types, top venues, top rated bands, friends, festivals and biggest days, then everything else.
- The bottom bar is one row of five, with icons: Home, Gigs, Bands, Friends and Stats. Venues, Upcoming, Calendar, Genres and T-shirts are in the menu.
- Settings, behind the cog, replaces More.
- The stored data and backups move to a new version. Records and backups from earlier versions still open. Save a backup before updating: an updated phone can't go back.
- A backup now includes your photos. Its name ends in .backup instead of .json.
- The backup reminder also appears after 20 new photos. A backup made without photos doesn't clear that part.
- Search also looks in gig notes and setlists. Songs have their own section in the results.
- Suggest genres sends band names to musicbrainz.org while a lookup you started is running. Find setlist opens setlist.fm with one band's name and the date. Nothing else goes anywhere unless you share it.
- The backup reminder also appears after 10 bands have had their genre changed.
- The Import and Cancel buttons stay in view on the import preview, instead of sitting below a long list.

### Fixed

- On T-shirts, the word Edit no longer splits over two lines beside a long description.
- Choosing a spreadsheet or backup did nothing if the screen was redrawn while the file picker was open, such as when an app update arrived.
- A file the phone can't open, such as one still in OneDrive, now gets its own message instead of "This isn't a spreadsheet".
