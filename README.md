# Gigzilla

A concert diary for your phone. Add and edit the gigs you've been to, with or without a signal, then look them up and see your stats.

**Status:** the first release (REQ-001) is built and ready to try on a phone. Friends and genres (REQ-002) are built. Notes, ratings and photos (REQ-003) and sharing (REQ-004) are built and being tested. Its address is <https://andy-ajn.github.io/gigzilla/>, which works once GitHub Pages is switched on and the app has been merged to `main`.

- [Product brief](docs/product-brief.md): what the app is for, and its four planned releases
- [REQ-001](docs/specs/REQ-001-add-edit-gigs.md): the spec for the first release
- [REQ-002](docs/specs/REQ-002-friends-and-genres.md): the spec for friends and genres
- [REQ-003](docs/specs/REQ-003-notes-ratings-photos.md): the spec for notes, ratings and photos
- [REQ-004](docs/specs/REQ-004-sharing.md): the spec for sharing with friends
- [REQ-005](docs/specs/REQ-005-friends-area.md): the spec for the Friends area
- [REQ-006](docs/specs/REQ-006-navigation.md): the spec for the menu, tabs and Settings
- [REQ-007](docs/specs/REQ-007-setlist-songs.md): the spec for exact setlists and song search
- [Decisions](docs/decisions/): why it is built the way it is

Gigzilla is an installable web app for Android and iPhone. Your records stay on your own device, unless you share something. Two other buttons use the internet: **Suggest genres** sends band names to MusicBrainz, and **Find setlist** opens a setlist.fm search for one band and date. It is a separate app from [Gig Log](https://github.com/andy-ajn/gig-log), which browses a concert spreadsheet.

## What it does

- **Add, edit and delete gigs.** Unfinished typing is kept if you close the app. Deleted items can be restored for 30 days.
- **Import a Gig Log spreadsheet.** You see a preview first, and importing again never undoes your edits.
- **Export to a spreadsheet**, change it in Excel, and import it again. You approve each change.
- **Jot a note at the gig** in two taps from Home, on the day and until noon the next day.
- **Rate** the gig and each band, up to five stars with halves.
- **Keep photos, posters and ticket stubs** with a gig. The app keeps its own copy, at most 2,048 pixels on the longest side. The original in your gallery isn't touched. A photo taken from inside the app may not be saved in the gallery, so use the camera app for shots that matter.
- **Record ticket prices and setlists.** Stats adds up what you spent each year, and what that comes to for each band you saw. It also picks out your dearest, cheapest and best-value gigs, and the bands you've spent the most on. **Find setlist** opens setlist.fm at the right night. Copy the songs there, then tap **Add setlist** and **Paste**, and the app tidies them up.
- **Search for a song** to see every time you've heard it, and who played it.
- **Back up and restore.** Save a backup and copy it off the phone, such as to OneDrive or Google Drive. It includes your photos, unless you choose Save without photos. Clearing the site's data in your browser deletes everything in the app, photos too.
- **Say who came.** Keep a list of friends, add one to many past gigs at once, and see which bands you've seen together. Friends has its own tab at the bottom.
- **Give each band a genre**, by hand or with suggestions from [MusicBrainz](https://musicbrainz.org). You check suggestions 20 at a time, and nothing is saved until you accept.
- **Look things up:** search, friends, genres, bands, venues, festivals, places, years, stats, calendar, upcoming gigs and T-shirts. Bands and friends can be sorted by most gigs or A to Z. The menu at the top lists every page, and five of them are also tabs at the bottom.
- **Share a gig as a link.** The gig is packed inside the link, so there is no server, and anyone who has the link can read it. Ratings, notes, price, who came and typed setlists are left out unless you tick them. On an iPhone, links open in Safari, so copy the link and paste it under Sharing in the installed app.
- **Swap gigs with a friend.** Make a file under Sharing. It has your past gigs, with ticket prices, who came, and your name on each one. A friend can load it to see the gigs you were both at, then add the others to their own diary.
- **Share a picture** of a gig or a year.
- **Settings**, behind the cog, holds import and export, backups, dark and light mode, icons on gig lists for friends and ticket prices (off until you turn them on), and recently deleted items.

A **gig** is one outing, so each day of a festival counts. **Headline sets** counts bands marked as headliner, which is the number Gig Log calls "gigs".

**Friends' names are in the files.** The exported spreadsheet and the backup both include them, along with your notes, ratings and ticket prices, so anyone you send one to can see them. A file for a friend includes names and ticket prices, but no notes or ratings. Photos are only in the backup.

Genre suggestions use data from MusicBrainz, under the [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/) licence.

## Run it on a computer

You need [Node.js](https://nodejs.org/) 22 or later. There is nothing else to install.

```
npm start
```

Then open <http://localhost:8000/gigzilla/>.

| To do this | Run |
| --- | --- |
| Build the files to publish, in `dist/` | `npm run build` |
| Run the quick tests | `npm test` |
| Run the tests in a real browser (needs Playwright with Chromium) | `npm run test:e2e` |

## Publishing

Every push to `main` is tested, built and published to GitHub Pages by [this workflow](.github/workflows/pages.yml). To switch it on, once: in the repo on GitHub, open Settings, then Pages, and under "Build and deployment" set Source to **GitHub Actions**.

Anyone with the address can open the app. They get an empty diary of their own: gigs stay on the device they were typed on. To publish it somewhere else, use the `dist` folder, not `app`.

## Get songs (switched off)

The app can also fetch a setlist in one tap, but that part is switched off until setlist.fm agrees that the app may keep the songs. It needs a small server to hold a secret key. See [setlist-server](setlist-server/README.md).

## How it's built

This repo uses an app factory: Claude Code agents that specify, build, test and release each requirement. The rules are in [`.claude/rules/factory.md`](.claude/rules/factory.md).

Never commit a real concert spreadsheet or backup file here. This repo is public.
