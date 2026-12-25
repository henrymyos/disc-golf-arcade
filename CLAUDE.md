@AGENTS.md

Run the verify skill before merging to main: `npm run verify -- --full` (see `.claude/skills/verify/SKILL.md`).

## Threat model

- **Who can reach it:** anyone, as a guest or signed in through Supabase Auth. Server actions are public endpoints: treat every argument as hostile, whatever the UI sends.
- **Protect first:** players' accounts and progress. `arcade_progress` stays own-row-only through RLS, and a cloud merge must never replace good progress with a blank or older copy.
- **Protect next:** the shared boards and storage. Only the service-role actions write scores, replays and events, after validation, size caps and `rateLimited`; the user id comes from `userIdFromToken`, never from the client. Names go through `cleanName`, and replay, challenge and transfer links through their validators.
- **Privacy:** play counters stay anonymous (no IP, name or email stored); `/api/stats` stays behind `STATS_TOKEN`.
- **Accepted, don't flag:** the game runs in the browser, so a determined player can fake a plausible score or edit their own local coins and unlocks (nothing is sold for money), and rate limits are per instance.
