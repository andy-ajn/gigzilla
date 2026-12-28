# Setlist server

This small server lets **Get songs** in Gigzilla fetch a setlist from setlist.fm. It holds the secret setlist.fm key, so the key is never in the app.

**Get songs is switched off.** Don't switch it on until setlist.fm has agreed, in writing, that Gigzilla may keep the songs.

## What it does

It takes one band name and one date, asks setlist.fm, and sends back the songs. It answers only `https://andy-ajn.github.io`. It keeps nothing, and its logs are switched off. Cloudflare, which runs it, can see the internet address of whoever asks, as any web host can.

## Switching it on

You need the agreement, a free [Cloudflare](https://dash.cloudflare.com/sign-up) account, and [Node.js](https://nodejs.org/) on a computer.

1. Sign in to setlist.fm and apply for a key. The link is on the [service's own page](https://api.setlist.fm/docs/1.0/index.html).
2. In a terminal, go to this folder: `cd setlist-server`
3. Sign in to Cloudflare: `npx wrangler login`
4. Publish the server: `npx wrangler deploy`. It prints an address like `https://gigzilla-setlists.your-name.workers.dev`.
5. Save the key: `npx wrangler secret put SETLISTFM_KEY`, then paste the key when asked. **Never put the key in a file here, or in a chat.** This repo is public.
6. Put the address from step 4 in `app/js/config.js`, as `SETLIST_SERVER`, with nothing after `.workers.dev`. Merging that to `main` switches Get songs on for everyone.

To switch it off again, make `SETLIST_SERVER` blank.

## If something goes wrong

| Get songs says | Likely cause |
| --- | --- |
| No signal, or the server can't be reached | The address in `config.js` is wrong, or the server isn't published |
| Too busy | setlist.fm's daily limit is used up, or there were more than 20 lookups in a minute |
| Isn't working right now | The key is missing or was turned down, or setlist.fm has a problem |
