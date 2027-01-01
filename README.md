# Rest in Promises

My 2026 as a pixel garden you can walk through. I started 37 public projects. 10 are graves, 3 are finished, and 24 are still growing. Click any of them to see its roots: its real commit history, going down through time.

- **Walk the year.** One path from January to December. Busy months are green, quiet ones are bare.
- **Dig.** Every project has roots, with its first commit, its busiest day and its last words.
- **Grow yours.** Type a GitHub name to get a garden of your own 2026, with a link and a picture to share.
- **Plant 2027.** The gate at the end leads to a shared garden. Plant a resolution as a twig and water it daily. Link GitHub and any public push waters it for you. Miss a day and it becomes a tombstone.

**Play it:** https://rest-in-promises.amit-ksh.workers.dev

Built for the [DEV New Year Challenge](https://dev.to/challenges/new-year-2026-12-30). Quitter's Day is the second Friday of January, which is 8 January in 2027.

## Run it

Needs Node.js 22.12 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000. With no keys it runs in **practice mode**: records go in `.data/practice.json`, epitaphs come from templates, and nothing touches Solana.

### See a busy garden

`npm run demo` writes an invented crowd to `.data/demo.json`. Start the app with `PRACTICE_FILE=.data/demo.json` and no `SPONSOR_SECRET_KEY` to walk among them. They never touch Solana. Add `?hour=22` to any address to see the garden at night.

### Use Solana

1. Run `npm run keygen`. It saves a new wallet to `.env.local` and prints its address.
2. Get devnet SOL for that address from https://faucet.solana.com.
3. Optional: put your own server in `SOLANA_RPC_URL`. A free [Helius](https://www.helius.dev) key works.
4. Restart the app. The footer now links to your records.

Each record costs one signature fee, paid by that wallet. `DAILY_CAP` limits how many it pays for in 24 hours.

### Use Gemini

Put `GEMINI_API_KEY` in `.env.local`. Gemini writes the epitaphs and screens names and resolutions before they become permanent. If the main model is busy, a faster one steps in. If both are, templates and a word filter take over. The free tier allows only a few requests a minute, so check your limits before a launch.

### Let visitors grow a garden

Put a `GITHUB_TOKEN` in `.env.local`. Make a fine-grained token that can only read public repositories. Without it, your own 2026 garden still works, and only `/u/<name>` and watering from GitHub are off.

### Use your own 2026

```
npm run graveyard -- your-github-name
```

This rebuilds `data/year-2026.json` from public GitHub history. It uses `GITHUB_TOKEN`, or the `gh` tool if you are signed in. Then put your own words in `data/mine.json`: `moments` by month (0 is January, 12 is the gate at the end), `notes`, `memories`, `finished` and `epitaphs` by project, and under `skip` any project that does not belong.

## How it works

- **Who is dead.** A project with the GitHub topic `delivered`, `finished` or `completed`, or listed under `finished` in `data/mine.json`, is finished and gets a gold star. Any other project is dead if it is archived, or if nothing was pushed in the last 21 days of 2026. The rest are still growing. See `fate` in `lib/year.ts`.
- **The 2026 garden is plain GitHub data.** `lib/github.ts` reads it, `lib/year.ts` picks the days worth showing, `lib/yard.ts` lays out the map and `lib/roots.ts` draws the roots. Private work is never counted.
- **Solana is the only database for 2027.** Planting, watering, carving a stone, changing a handle and revealing a secret are each one memo transaction. The server reads them back with `getSignaturesForAddress` and replays them through the rules in `lib/game.ts`.
- **A push can water a plant.** The player signs a memo that links a GitHub name or repository. A timer in `worker.js` runs every five minutes, asks GitHub for the latest pushes, and writes one sponsor-signed memo for each plant that earned its day. It uses GitHub's push time, because commit dates can be faked. `lib/game.ts` checks every one of these records again, so a push from another day or another repository is ignored. The timer waters up to five plants each run. Outside Cloudflare, call `POST /api/tend` with the `x-tend` header from `worker.js` on a schedule.
- **Nobody can backdate a day.** The rules use Solana's block time. A record for a missed day is ignored, even if the site's owner writes it.
- **No wallet needed.** The browser makes an ed25519 key and signs each move. The sponsor wallet pays.
- **Hidden resolutions stay hidden.** The text is encrypted in the browser with a key made from the player's own key. Revealing it publishes that one key, so anyone can check it is the text from day 1. See `lib/seal.ts`.
- **Every sprite is drawn by code.** `lib/pixels.ts` grows each plant from its owner's key, so no two are the same. `npm run sprites` draws them all on one sheet.
- **Spots are saved by number.** Never change the layout in `lib/world.ts` once people have planted.
- **Two signatures in every memo.** The player's proves who made the move. The sponsor's proves it passed the word filter. Forged memos are skipped.
- **It proves the check-in, not the gym.**

## Deploy

The live site runs on Cloudflare Workers.

1. Change `name`, `service` and `SITE_URL` in `wrangler.jsonc` to your own.
2. Fill in `.env.local`. `SOLANA_RPC_URL` needs a server with your own key, because the free public ones refuse requests from Cloudflare.
3. Run `npx wrangler login`, then `npm run deploy`.

The script builds in a clean folder without your `.env` files, checks that no key is in the build, and sends the keys as encrypted secrets.

On another host, set the variables from `.env.example`. `SITE_URL` must be the public address, or X will not show the share cards.

Use a separate wallet that holds only a little SOL. If something nasty gets through, add the player's id to `HIDDEN_PLAYERS`. That hides it from the site, but it stays on Solana.

## Check it

```
npm test
npm run build && npm run e2e
```

`e2e` plays the built app in Chrome, on desktop and phone sizes, with a clock it can move.

## Known limits

- A visitor’s garden covers up to 100 repositories from the year and shows up to 48 projects. Roots read the newest 500 commits, plus the very first.
- Share cards leave out names and epitaphs in scripts whose letters join, such as Devanagari and Arabic, because the image library misdraws them. The pages show them correctly.
- Nobody checks that an X handle or a linked GitHub name belongs to the person who typed it, so the site says "not verified" next to it.
- The garden shows up to 3,000 plants.
- A player's time zone is fixed when they join.
- Devnet can be reset by its operators. Set `SOLANA_CLUSTER=mainnet-beta` for permanent records, which cost real SOL.

The tombstone idea grew out of [Museum of Me](https://github.com/amit-ksh/museum-of-me). Font: Jersey 20, under the SIL Open Font License.
