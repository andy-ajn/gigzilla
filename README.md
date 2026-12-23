# Gigzilla

A concert diary for your phone. Add and edit the gigs you've been to, with or without a signal, then look them up and see your stats.

**Status:** the first release (REQ-001) is built and ready to try on a phone. Its address is <https://andy-ajn.github.io/gigzilla/>, which works once GitHub Pages is switched on and the app has been merged to `main`.

- [Product brief](docs/product-brief.md): what the app is for, and its four planned releases
- [REQ-001](docs/specs/REQ-001-add-edit-gigs.md): the spec for the first release
- [Decisions](docs/decisions/): why it is built the way it is

Gigzilla is an installable web app for Android and iPhone. Your records stay on your own device. It is a separate app from [Gig Log](https://github.com/andy-ajn/gig-log), which browses a concert spreadsheet.

## What it does

- **Add, edit and delete gigs.** Unfinished typing is kept if you close the app. Deleted items can be restored for 30 days.
- **Import a Gig Log spreadsheet.** You see a preview first, and importing again never undoes your edits.
- **Export to a spreadsheet**, change it in Excel, and import it again. You approve each change.
- **Back up and restore.** Save a backup and copy it off the phone, such as to OneDrive or Google Drive. Clearing the site's data in your browser deletes everything in the app.
- **Look things up:** search, bands, venues, festivals, places, years, stats, calendar, upcoming gigs and T-shirts.

A **gig** is one outing, so each day of a festival counts. **Headline sets** counts bands marked as headliner, which is the number Gig Log calls "gigs".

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

## How it's built

This repo uses an app factory: Claude Code agents that specify, build, test and release each requirement. The rules are in [`.claude/rules/factory.md`](.claude/rules/factory.md).

Never commit a real concert spreadsheet or backup file here. This repo is public.
