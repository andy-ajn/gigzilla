# Gigzilla

Gigzilla is a personal concert diary: add, edit and look up gigs, offline, on a phone. Andy uses
it, and friends will run their own copies. It is an installable web app. Read
`docs/product-brief.md` for the whole picture and the shared data model.

This repo uses the app factory (see `.claude/rules/factory.md`). Start a requirement with
`/spec`, and check progress with `/factory-status`.

## Stack and constraints

- Language and framework: installable web app (PWA). Plain
  JavaScript, no framework. App files are in `app/`, rules without screens in `app/js/core/`. See
  `docs/decisions/`.
- Runs on (devices, OS or browser versions): Chrome on a Galaxy S24+ (Andy's test phone). Use only
  features Safari on iPhone also has.
- Dependencies policy: as few as possible, bundled in the repo and working offline. Each library in
  the app needs a decision record. Test-only libraries are fine.
- Anything that must not change: works fully offline; no account or tracking; no server, except the optional setlist server in REQ-007, which is off until setlist.fm agrees; later
  versions must open older data and backups.

## Commands

Agents use these exact commands. Keep them current.

| Purpose | Command |
| --- | --- |
| Build | `npm run build` (writes `dist/`, which is what gets published) |
| Unit tests | `npm test` |
| Device or integration tests | `npm run test:e2e` (needs Playwright and Chromium on the machine) |
| Run locally | `npm start`, then open http://localhost:8000/gigzilla/ |
| Lint or format | None. The build checks the JavaScript for syntax errors |

## Release

- Version lives in: `package.json` (the build copies it into the app)
- Published to: GitHub Pages at https://andy-ajn.github.io/gigzilla/, from `dist/`, on every push to `main`. Needs Settings > Pages > Source set to "GitHub Actions" once
- CI workflows: `.github/workflows/pages.yml` (unit tests and build on every pull request; also publishes from `main`). The browser tests are run by hand

## App-specific rules

- This repo is public. Never commit real concert records, spreadsheets, backups or friends' names.
  Tests use made-up data.
- Keep `SETLIST_SERVER` in `app/js/config.js` blank until Andy confirms that setlist.fm has agreed in
  writing. Never commit its key. Tests use made-up answers and never contact setlist.fm.
- Gig Log (https://github.com/andy-ajn/gig-log) is reference only. Never change it.
- Gigzilla shares a browser storage area with Gig Log. Follow the storage names table in REQ-001.
- Write for Andy in plain words: he is not a professional developer. Use en-AU spelling and
  day-first dates.
