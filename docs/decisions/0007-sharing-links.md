# 0007: A shared gig travels inside its link

- **Date:** 2026-12-26
- **Spec:** REQ-004
- **Status:** accepted

## Context

Andy wants to send a gig to a friend, with no server. It has to work between Android and iPhone, and through ordinary messaging apps.

## Decision

- The whole gig is inside the link, after `#/shared/`. Browsers don't send that part to the website.
- It has three parts, separated by full stops: the version, a check code, and the gig as compressed text. The browser's own compression is used, so there is no library.
- A link that is damaged, cut short, or from a newer version is refused with a reason. Everything read from a link is checked and shown as plain text.
- The gig is taken out of the address once it has been read, so it doesn't stay in the browser's history.
- The link holds the gig's hidden code. The added gig keeps it as `sharedId`, so opening the link again finds it, even after its date or place is corrected. Older versions ignore this value, so the data version doesn't change.
- A friend's file for comparing is plain text ending in `.txt`, because Chrome won't share the app's own kinds of file.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| Everything inside the link | One tap; works in any messaging app; no server | Limited length; anyone with the link can read it |
| A small file for each gig | No length limit | More steps to open, above all on iPhone |
| Store it online and send a short link | Short links | Needs a server, which Andy has ruled out |

## Consequences

- Links are limited to 8,000 characters. That is a cautious guess, which AC18 checks in a real messaging app. A 40-band festival fits. Long notes and typed setlists may not, and then the app says what to untick.
- On iPhone, a link opens in Safari, which can't see the installed app's records. The friend copies the link and pastes it into the app.
- Older browsers that can't compress (Safari before 16.4) can't send or open links. They get a message.
- Since 29 December 2026, each gig in a friend's file is packed the same way as in a link, with its price and people, so both are checked by the same code. The file is now version 2. Version 1 files can still be compared.
