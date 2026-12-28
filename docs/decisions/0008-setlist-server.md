# 0008: A small server for setlist.fm's key, off until they agree

- **Date:** 2026-12-29
- **Spec:** REQ-007
- **Status:** accepted

## Context

Andy wants a gig's songs fetched from setlist.fm. Its service needs a secret key, and everything in Gigzilla is public. Its [terms](https://www.setlist.fm/help/api-terms) also don't let an app keep the data for long, so it needs their agreement. Andy asked for the feature to be built on the assumption that they agree. They haven't yet.

## Decision

- A small server, meant for Cloudflare Workers, holds the key. It passes on one band name and one date, and returns a shortened answer. It keeps nothing, has no logs switched on, and answers only Gigzilla's own web address.
- The feature is switched on by putting the server's address in `app/js/config.js`. It is blank, so the published app shows nothing of it and isn't allowed to contact any such server.
- Songs are kept as text in the setlist each band already has. A song is worked out from its line whenever it's needed, so there is no new data version.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| A small server on Cloudflare Workers | The key stays secret; the free plan allows [100,000 requests a day](https://developers.cloudflare.com/workers/platform/limits), far more than setlist.fm's own limit | One more thing to set up |
| The key inside the app | No server | Anyone could read it, which the terms forbid |
| Each person gets their own key | No server | Too much to ask of friends. It also wasn't tested whether a web page may contact setlist.fm directly |

## Consequences

- The app still works fully without the server. Find setlist and Paste don't need it.
- The check on the web address stops other websites, not someone writing their own program. The rate limit and setlist.fm's daily limit cap what they could use.
- The answers follow setlist.fm's published description, but its real service hasn't been tried.
