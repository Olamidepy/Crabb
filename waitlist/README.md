# Crabb · Season 0 Waitlist

> **Hunt. Dodge. Survive.**
> The waitlist for **Crabb**, a 3D GameFi crab game on Robinhood Chain. Visitors watch the game's intro, claim a crab, pick a clan, finish four X tasks, drop a wallet address and get a shareable crab card with an invite link. The first 300 crabs mint free.

Built the same way as Kabcrash: a three.js world behind the page, a Cloudflare Worker for the API, and a D1 (SQLite) database for entries.

## What's on the page

- **Gate + intro**: "Enter Crabb" plays the game's own intro with sound: heartbeat, the ember falls, the crab lands on its rock, the islands rise and CRABB appears. Skip any time.
- **Camera follows the page**: each section has its own shot. The islands section flies the camera to each of the five islands and blends the sky into that island's colours.
- **Join flow**: X username (profile picture appears when found), four tasks (follow, repost, comment, notifications), Robinhood Chain wallet address. No signature, no seed phrase.
- **Crab card**: a 1200 × 1500 PNG drawn in the browser with the visitor's handle, picture, clan, position and XP. Share on X, copy or save.
- **Clans**: seven shell colours. Picking one repaints the 3D crab on the rock and the card.
- **Referrals**: every entry gets a 6-character invite code (`?ref=code`). Self-referrals don't count.
- **Sound**: the game's chiptune soundtrack, with an on/off switch and volume in the nav.

## Files

```
index.html            page markup
src/config.js         EDIT THIS: X handle, site URL, chain, launchpad, free mints, pinned post, clans, crabs
src/main.js           page logic, join flow, camera shots on scroll
src/style.css         design
src/scene/            the 3D world (same code as the game) and the intro
src/ui/api.js         talks to /api, falls back to a local demo when there's no backend
src/ui/card.js        draws the crab card
src/ui/portraits.js   renders crab portraits for the cards
worker/index.js       Cloudflare Worker: /api/stats and /api/join
worker/schema.sql     database table
wrangler.toml         Cloudflare settings
public/brand/         favicon and social preview image
```

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:5180. Without the backend, the waitlist works in demo mode (saved in your browser only).

To run with the real backend and a local database:

```bash
npm run db:init:local
npm run cf:dev
```

Open http://localhost:8787.

## Before launch

Edit `src/config.js`:

```js
xHandle: 'crabbgame',          // your X handle, no @
siteUrl: 'https://crabb.xyz',  // your domain
chain: 'Robinhood Chain',
launchpad: 'Programmable',
freeMints: 300,
pinnedPostUrl: 'https://x.com/crabbgame/status/…',  // the pinned launch post
```

## Deploy to Cloudflare

```bash
npx wrangler login
npx wrangler d1 create crabb-waitlist     # paste the database_id it prints into wrangler.toml
npm run db:init                           # creates the table
npm run cf:deploy                         # builds and deploys
```

Then add your domain in the Cloudflare dashboard (Workers & Pages → crabb → Settings → Domains).

## Admin panel

Everyone who joins is listed at **/admin** on your site (for example https://crabb.xyz/admin).
You can search, filter by clan, mark people as verified after checking their X tasks, remove entries,
export a CSV and copy all wallet addresses.

Set the admin password once (at least 8 characters). It is stored as a Cloudflare secret, not in the code:

```bash
npx wrangler secret put ADMIN_PASSWORD
```

To change it later, run the same command again. For local testing with `npm run cf:dev`,
put `ADMIN_PASSWORD=something` in a `.dev.vars` file (it is ignored by git).

## Export the waitlist

```bash
npx wrangler d1 execute crabb-waitlist --remote \
  --command "SELECT id AS position, handle, wallet, clan, invites, verified, created_at FROM entries ORDER BY id" \
  --json > waitlist-export.json
```

Mark entries as verified after checking their tasks on X:

```bash
npx wrangler d1 execute crabb-waitlist --remote --command "UPDATE entries SET verified = 1 WHERE handle = 'someone';"
```

## License

MIT
