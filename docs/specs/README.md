# Specs

One file per requirement, named `REQ-NNN-short-name.md`, written by `/spec` from the
template in `.claude/factory/templates/spec.md`. Each spec's front matter holds its status:

`draft` → `approved` → `in-build` → `built` → `verified` | `failed` → `released` (or `dropped`)

Only the user approves a spec. Work in progress updates the spec on its `req/` branch, so
this index on `main` can lag until the branch is merged; `/factory-status` checks both.

| ID | Title | Status | Release |
| --- | --- | --- | --- |
| [REQ-001](REQ-001-add-edit-gigs.md) | Add and edit gigs in the app, with import, export and backup | verified | |
| [REQ-002](REQ-002-friends-and-genres.md) | Friends at gigs, and a genre for each band | verified | |
| [REQ-003](REQ-003-notes-ratings-photos.md) | Notes, ratings and photos for each gig | verified | |
| [REQ-004](REQ-004-sharing.md) | Sharing with friends, and quicker setlist links | verified | |
| [REQ-005](REQ-005-friends-area.md) | A Friends area beside Gigs, Venues and Bands | verified | |
| [REQ-006](REQ-006-navigation.md) | A top menu, five tabs, and Settings instead of More | verified | |
| [REQ-007](REQ-007-setlist-songs.md) | Exact setlist lookup, and songs you have heard | verified | |
| [REQ-008](REQ-008-gig-list-icons.md) | Icons on gig lists for friends and ticket price | verified | |
