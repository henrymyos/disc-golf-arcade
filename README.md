# Disc Golf Arcade

A retro pixel-art disc golf game for phone and desktop. Pull back to aim, pick a disc and a release angle, read the wind and the slope, and try to beat today's Daily. It's free, needs no account, and plays offline once it has loaded.

**Play it:** https://discgolfarcade.com

![A hole of Disc Golf Arcade: two throws to a birdie on a par 3](docs/hole.webp)

## What's in it

- **Daily Challenge:** a fresh 9-hole course every day (same for everyone), three star goals tuned to how hard it plays, its own leaderboard, and one Daily streak with earned freezes that cover missed days; finishing the Daily pays the coin reward.
- **Courses:** fixed championship courses (Glendoveer East, Winthrop Lake, Olympus) plus seeded tour venues, each with a leaderboard.
- **2026 Pro Tour:** the real season in 21 stops, with 28 real courses rebuilt hole by hole from their caddie books: Olympus, Parc des Familles, Hornets Nest, Disc Side of Heaven, Bad Rock Creek, Harvey Penick, Sprinkle Valley, Swenson Park A and B, Milo McIver, Glendoveer East, Ymergården, Ale Disc Golf Center, Kippis, Brighton "Majestic", Eureka Lake, Sunset Hills, Northwood Black, Pickard Park, The Preserve, Black Locust South, Kensington Toboggan, Idlewild, Brewster Ridge, Fox Run Meadows, Maple Hill, Winthrop Gold and Ivy Hill. Full rounds only. Personal bests per course, and one course a week gets its own leaderboard.
- **Career:** a sandbox pro career from age 20: four skills (power, control, putting, mental) trained between seasons, amateur to pro schedules, sponsors, rivals, world rank, a separate disc bag and cosmetics.
- **Ranked:** monthly seasons with placement rounds, tiers and an all-time board.
- **Tournaments:** multi-round events against a simulated field, with cuts and live standings.
- **Online:** private lobbies over Supabase Realtime with live ghosts of the other players' throws; challenge links that replay your exact round; shareable round replays, and a video of any replayed hole (720x1280, made on the device).
- **Practice:** Putting and Accuracy minigames (each with a board), One Shot (20 set shots, one throw each, up to 3 stars, a shot of the day, badges at 30 and 60, and a link that dares a friend to beat your throw, with its own preview picture), any hole on any course, and an animated How to Play.
- **Progress:** levels with disc drafts, 20 achievements, a Next-goal card, coins, and a shop of disc skins, trails, baskets, aim lines, course themes and celebrations.
- **Feel:** a flight model with turn, fade, glide, wind and elevation; sound, haptics, screen shake and particles; a phone layout that fills the screen and a three-column desktop layout with keyboard shortcuts; arrow keys or a gamepad can aim and throw, and a gamepad also walks the menus (A picks, B closes a panel).
- **Accounts are optional:** guests play everything. Signing in syncs progress across devices and keeps your leaderboard name yours.

## How it's built

Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Supabase, Vercel.

| Part | Where | What it does |
|---|---|---|
| Game logic | `lib/discgolf/*` | Pure, deterministic TypeScript: course generation from a seed, flight physics, scoring, career, ranked, tournaments, wallet, goals. No React, no I/O, unit-tested. |
| The game | `components/disc-golf-game.tsx` | One client component that owns the round state and draws everything to a 320×448 canvas, upscaled with `image-rendering: pixelated`. |
| Screens | `components/panels/`, `components/menu/`, `components/play/` | Menu, panels (career, shop, ranked, …), the in-round controls and the desktop side columns. |
| Helpers | `components/game/` | Canvas drawing, course info, storage keys, online/ghost helpers. |
| Save + sync | `lib/progress.ts` | Progress lives in `localStorage`; signed-in players mirror it to the `arcade_progress` table (row-level security, own row only) with a loss-free merge. |
| Leaderboards | `actions/arcade.ts`, `lib/leaderboard/` | Server actions with the service-role key write through a `SECURITY DEFINER` RPC that keeps each player's best. Signed-in rows are keyed by user id; guests post under a chosen name or skip. |
| Online | Supabase Realtime channels | Lobbies, per-hole scores and ghost throws. |

## Run it locally

```bash
npm install
npm test            # vitest
npx tsc --noEmit
npm run lint
```

**Environment** (`.env.local`, gitignored; set the same names in Vercel):

| Variable | Needed for |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sign-in, leaderboards, online lobbies |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side leaderboard writes (`lib/supabase/admin.ts`); never exposed to the browser |
| `STATS_TOKEN` (optional) | `/api/stats` play-counter totals; unset = 401 |
| `NEXT_PUBLIC_SUPPORT_URL` (optional) | The "Support the Arcade" tip link; unset = every support link is hidden (`lib/support.ts`) |

**Keep test rounds off the live leaderboard.** `.env.local` holds the real Supabase project, and environment variables set in the shell override it. Point Supabase at a dead address when you play locally:

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 \
NEXT_PUBLIC_SUPABASE_ANON_KEY=dead \
SUPABASE_SERVICE_ROLE_KEY=dead \
npm run dev
```

Everything works offline except sign-in, leaderboards and online lobbies (board requests fail after a few seconds).

`npm run dev` runs `scripts/dev-cache-guard.mjs` first. It clears Turbopack's dev cache (`.next/dev`) if the project has moved folders since the cache was built, which used to crash dev with "Next.js package not found".

### Verify (smoke test)

```bash
npm run verify             # ~1.5 min: boots next dev on :4990, plays a full round at 390 + 1440 px
npm run verify -- --full   # tsc, eslint, vitest and next build first; run before every merge to main
```

`scripts/verify/verify.mjs` drives headless system Chrome through the dev-only `window.__dga` hooks: the home menu, a full challenge round to the results screen (Skip on the name prompt), keyboard and gamepad throw/pause, Daily and a Pro Tour stop. It prints PASS/FAIL per check, exits with the failure count and saves screenshots to `/private/tmp/dga-verify/<timestamp>/`. Browser requests that would leave the machine are aborted and Supabase points at a dead address, so a run never touches the live leaderboard; the Next server and build still GET Google Fonts (read-only), and the first run installs `scripts/verify/node_modules` from npm. Not covered: sign-in, online play, leaderboards, and real display-synced frame pacing (rAF runs on a 16 ms timer). Agent notes: `.claude/skills/verify/SKILL.md`.

### The README clip

`scripts/capture-hole.mjs` records `docs/hole.webp` from a local dev server: a bot plays a practice hole using the dev-only `window.__dga` probe, and `img2webp` (`brew install webp`) stitches the frames. The comment at the top of the script has the command.

## Database

SQL lives in `supabase/`. Apply new migrations in the Supabase SQL editor, then deploy.

- `arcade_scores.sql`, `arcade_progress.sql`: the original tables and RPC.
- `2026-10-15_arcade_scores_user_id.sql`: signed-in leaderboard rows keyed by user id, and guest names that can't take a signed-in player's name. The code falls back to the old behaviour until it's applied, and the migration keeps the currently deployed site working, so it's safe to apply before deploying.

## Notes

- Disc molds and course/event names are real (Innova, Discraft, Latitude 64, …). That's fine for a free fan game; they'd need generic names before charging for anything.
