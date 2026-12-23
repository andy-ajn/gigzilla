# Gigzilla

A concert diary for your phone. Add and edit the gigs you've been to, with or without a signal, then look them up and see your stats.

**Status:** specified, not built yet. There is no app to install so far.

- [Product brief](docs/product-brief.md): what the app is for, and its four planned releases
- [REQ-001](docs/specs/REQ-001-add-edit-gigs.md): the approved spec for the first release

Gigzilla will be an installable web app for Android and iPhone. Your records stay on your own device. It is a separate app from [Gig Log](https://github.com/andy-ajn/gig-log), which browses a concert spreadsheet.

## How it's built

This repo uses an app factory: Claude Code agents that specify, build, test and release each requirement. The rules are in [`.claude/rules/factory.md`](.claude/rules/factory.md).

Never commit a real concert spreadsheet or backup file here. This repo is public.
