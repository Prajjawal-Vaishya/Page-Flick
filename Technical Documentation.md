# Page Flick — Technical Documentation

This document describes the current Devvit Web implementation. Page Flick is a
React and TypeScript application with a Canvas 2D game client, a Hono server,
and Redis-backed Reddit features. It is not a single-file HTML prototype.

## Runtime and build

[`devvit.json`](./devvit.json) declares two post entrypoints: the inline
`default` feed card (`splash.html`) and the expanded `game` view (`game.html`).
The server bundle is `dist/server/index.cjs`. Reddit user access and Redis are
enabled in the Devvit configuration; the subreddit moderator menu, daily
scheduler, and install trigger call internal server endpoints.

Vite and `@devvit/start/vite` build the client and server bundles. The local
`npm run dev` preview can run outside Reddit; the API client then falls back to
localStorage for local profile, grade, stamp, and Endless leaderboard data.
Those local values are a development convenience, not shared Reddit data.

## Architecture

```text
src/
├── shared/       # Pure game rules, deterministic generation, types and constants
├── client/       # React views, Canvas engine, rendering, audio and API client
└── server/       # Hono API/internal routes and Reddit/Redis services
tests/            # Vitest unit and API tests
```

### Shared game logic

- `prng.ts` provides UTC date information, string hashing, seeded Mulberry32,
  and small numeric helpers.
- `textbook.ts` creates the date-seeded daily ten-page book and deterministic
  Endless pages, including twist, formation, diagram, obstacle, and wet-zone
  placement.
- `physics.ts` implements the shared cutter simulation and shot evaluation.
- `ai.ts` searches and simulates candidate Classroom AI shots.
- `scorecard.ts`, `flairs.ts`, and `stamps.ts` contain deterministic grade,
  sharing, milestone, and stamp rules.
- `types.ts` defines the contracts shared by client and server.

### Client

`splash.tsx` renders the Reddit feed card and requests expanded mode. `App.tsx`
owns the expanded experience and calls `gameApi.ts`. `GameController.ts`
coordinates match state, pointer input, physics, and animation. Canvas renderers
draw the desk, pages, diagrams, overlays, and book cover; cached bitmaps reduce
repeated drawing work. Audio effects are synthesized with the Web Audio API.

The logical game surface is `860 × 600` pixels. The simulation uses a fixed
`1/60` second step with two physics substeps. The Canvas scales to its
container, and a portrait-phone CSS layout rotates the expanded view while
`canvasUtils.ts` maps pointer coordinates back to logical game coordinates.

## Game simulation

### Input and turns

Pointer Events handle mouse and touch. Dragging away from the launch point
determines direction and power; a pull shorter than the `14px` deadzone cancels
the shot. The launch pull is bounded by the game constants. Daily Duel accepts
input for the human player while the selected AI takes its own turn; Pass &
Play alternates local players. Endless Exam ends on a miss.

### Motion, collision, and score

`stepCutterPhysics` advances position, angle, and spin at a deterministic fixed
timestep. It applies desk, dry-paper, or wet-paper friction, spine effects,
desk boundaries, and collisions against rotated obstacle rectangles. Obstacles
carry restitution values: rulers use `0.28`; rubber erasers use `0.92`.

The sharpener stops below the configured speed threshold. At rest, `evaluateShot`
checks its center against each diagram's centered inner core, whose area is
approximately 55% of the full illustration. A core landing is a Direct Hit
(`+2`, or `+3` on Topper Exam Period); overlap with the outer illustration
within the sharpener hit radius is an Edge Touch (`+1`); all other landings are
misses.

The same simulation is used to evaluate AI candidates and to calculate replayed
ghost shots. The Easy, Mid, and Hard solvers differ in candidate budget, aim
variation, target preference, and whether they consider rubber bank shots.

## Daily content generation

`getUTCDateInfo` supplies the UTC ISO date and edition number. A hash of the
daily seed initializes Mulberry32, which makes the ten-page textbook
reproducible for that date. Subject selection uses the UTC weekday. The daily
twist rotates among Water Stain, Geometry Scale, Heavy Spine, and Topper Exam.

Pages combine five formations: Open Page, Scale Shield, Backboard Bank, Angled
Ruler Bank, and Wet-Skid Backboard. Endless Exam derives each page from the date
and page index, and groups progression into Warm-up, Classwork, Exam Mode, and
Topper Zone.

## Server APIs

`src/server/index.ts` mounts `/api` and `/internal` Hono routes.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/init` | Returns the current Reddit profile, daily grade and twist, ghost opponent, leaderboard, and page community data. |
| `GET /api/page-community` | Loads community marks and margin stamps for one validated page. |
| `GET /api/leaderboard` | Returns the daily Endless leaderboard, Class Monitor, and active-player count. |
| `POST /api/duel/submit` | Saves a Duel ghost run and marks, locks the first daily grade, updates profile and flair eligibility. |
| `POST /api/endless/submit` | Saves a qualifying Endless score and page marks, then updates profile and leaderboard data. |
| `POST /api/passplay/submit` | Records a completed local Pass & Play match for profile milestones. |
| `POST /api/margin-stamp` | Validates and stores a preset community stamp for a page. |
| `POST /api/comment` | Posts a bounded scorecard comment to the current Reddit post as the user. |
| `POST /internal/menu/post-daily` | Creates a daily textbook post from the moderator menu. |
| `POST /internal/scheduler/daily-post` | Creates at most one scheduled post per UTC day. |
| `POST /internal/triggers/on-install` | Creates the current day's post on install if no post has been recorded. |

Reddit identity and side effects are isolated in `redditService.ts`. The
service obtains the current user and Snoovatar, submits comments, applies
subreddit flairs, and creates the daily custom post.

## Redis data and retention

`storageService.ts` owns Redis persistence. User profiles and stats track
streaks, match totals, best scores, AI wins, and flairs. Daily data includes:

- `pf:grade:{date}:{username}` — the first completed Duel's grade and result,
  retained for seven days.
- `pf:ghosts:{date}` — recorded Duel runs, capped at 30 per day and retained
  for 14 days.
- `pf:endless:lb:{date}` and `pf:endless:meta:{date}` — daily Endless ranks and
  display metadata, retained for 14 days.
- `pf:marks:{date}:{page}` and `pf:stamps:{date}:{page}` — page marks and
  community stamps, retained for 14 days and capped per page.
- `pf:players:{date}` — distinct active Reddit users for the day, retained for
  14 days.

The first-grade rule is applied on the server: later Duel submissions return
the stored grade rather than replacing it. The daily Redditor ghost pool is
used when an eligible run exists; otherwise the game can use its Classroom AI
opponent.

## Local development and checks

The `package.json` scripts are:

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
npm run dev:devvit
```

`npm run typecheck` checks the client, server, and test TypeScript projects;
`npm test` runs Vitest; and `npm run build` creates the production bundles.
`npm run dev:devvit` starts a Devvit playtest.
