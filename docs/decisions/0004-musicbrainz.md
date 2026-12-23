# 0004: Genre suggestions from MusicBrainz, one request a band

- **Date:** 2026-12-23
- **Spec:** REQ-002
- **Status:** accepted

## Context

Andy wants genres suggested from a free online database. The app has no server, so the page has to ask the database itself. The service allows about one request a second and is often busy.

## Decision

The app searches MusicBrainz by band name, and reads the genre votes from the `tags` in the search answer. It makes one request for each band, at least 1.1 seconds apart. A fixed table in `app/js/core/genres.js` maps detailed genres to the app's list.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| Search only, using `tags` | Half the requests: about 15 minutes for 800 bands, not 27 | Tags include words that aren't genres. The table ignores them |
| Search, then the artist's own page with `inc=genres` | Only real genres come back | Twice the requests to a busy service |

On 23 December 2026 both were fetched for two well-known bands. Every genre had the same number of votes in both answers.

## Consequences

- The security rule in `index.html` lets the page contact `musicbrainz.org` and nowhere else.
- MusicBrainz asks apps to name themselves in the User-Agent header. A web page can't reliably set it, so the app doesn't. MusicBrainz sees the site's address instead. If it ever blocks the app, setting genres by hand still works.
- The service may ask for a longer wait in its `retry-after` header. A web page may not be allowed to read that header, so the app also waits 2, 4, 8, then 16 seconds by itself, and pauses after 5 busy answers in a row.
- Some of its busy answers (HTTP 504) can't be read by a web page at all, and look the same as a lost signal. If the phone says it is online, the app treats them as busy and tries again.
- A browser lock lets only one window look bands up at a time.
- The votes are kept with each waiting suggestion, so changing the genre list also updates suggestions not yet reviewed.
- Genre data has a non-commercial licence (CC BY-NC-SA 3.0). The app credits MusicBrainz, and must not be sold while it uses this data.
