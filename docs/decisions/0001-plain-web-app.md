# 0001: Plain web app with no framework

- **Date:** 2026-12-23
- **Spec:** REQ-001
- **Status:** accepted

## Context

The app is an installable web page that must work offline for years with little upkeep. The dependencies policy is "as few as possible".

## Decision

Plain JavaScript, HTML and CSS in `app/`, with no framework. Records live in the browser's own database (IndexedDB). Rules that don't need a screen are in `app/js/core/`, so tests can run them directly. A small script (`tools/build.mjs`) copies `app/` to `dist/`, and gives the offline copy a new name whenever any file changes.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| Plain JavaScript | Nothing to update; Gig Log's rules and look carry over | More code to draw screens by hand |
| A framework such as React or Svelte | Less hand-written screen code | Many packages and a build chain to keep current |

## Consequences

- Publish the `dist/` folder, not `app/`. Forgetting to change a version number can't leave phones on an old copy.
- A new version waits until the app is closed or "Update now" is tapped, so it can't interrupt typing.
- Everything kept in the browser starts with `gig-diary`: the database, the offline files, and small settings such as the colours and how a list is sorted. The name avoids both Gig Log's names and the app's own name, which may change.
