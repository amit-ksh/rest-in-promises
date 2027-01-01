# Rest in Promises

One shared pixel garden for everyone's 2027 resolutions. Yours starts as a young twig and grows every day you keep it. On a day you have not watered it yet, it dries out. Miss a day and it becomes a tombstone on the same spot.

- **Walk around.** Tap or use the arrow keys, and open any plant to read its diary.
- **Post updates.** Each day you water, you can add a short line that appears above your plant.
- **Hide your resolution.** Your browser locks it, and only you can read it until you reveal it.
- **Add your X handle** and dare friends. Their plants grow next to yours.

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

### Use your own 2026

```
npm run graveyard -- your-github-name
```

This rebuilds `data/graveyard-2026.json` from public GitHub history. Then write your own jokes in `data/epitaphs.json`, and list any project that does not belong under `skip`.

## How it works

- **Solana is the only database.** Planting, watering, carving a stone, changing a handle and revealing a secret are each one memo transaction. The server reads them back with `getSignaturesForAddress` and replays them through the rules in `lib/game.ts`.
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

- Share cards leave out names and epitaphs in scripts whose letters join, such as Devanagari and Arabic, because the image library misdraws them. The pages show them correctly.
- Nobody checks that an X handle belongs to the person who typed it, so the site says "not verified" next to it.
- The garden shows up to 3,000 plants.
- A player's time zone is fixed when they join.
- Devnet can be reset by its operators. Set `SOLANA_CLUSTER=mainnet-beta` for permanent records, which cost real SOL.

The tombstone idea grew out of [Museum of Me](https://github.com/amit-ksh/museum-of-me). Font: Jersey 20, under the SIL Open Font License.
