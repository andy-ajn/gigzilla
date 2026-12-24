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

### Changed

- The top bar shows the app's icon and name, with buttons for Search, Settings and the menu.
- The bottom bar is one row of five, with icons: Home, Gigs, Bands, Friends and Stats. Venues, Upcoming, Calendar, Genres and T-shirts are in the menu.
- Settings, behind the cog, replaces More.
- The stored data and backups move to a new version. Records and backups from the earlier version still open. Save a backup before updating.
- Suggest genres is the one thing that sends anything off the phone: band names go to musicbrainz.org while a lookup you started is running.
- The backup reminder also appears after 10 bands have had their genre changed.
- The Import and Cancel buttons stay in view on the import preview, instead of sitting below a long list.

### Fixed

- On T-shirts, the word Edit no longer splits over two lines beside a long description.
- Choosing a spreadsheet or backup did nothing if the screen was redrawn while the file picker was open, such as when an app update arrived.
- A file the phone can't open, such as one still in OneDrive, now gets its own message instead of "This isn't a spreadsheet".
