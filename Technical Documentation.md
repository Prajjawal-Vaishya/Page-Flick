<div align="center">

<h1>⚙️ Page Flick · Technical Guide</h1>

<p><strong>From a Reddit feed card to deterministic shots and Redis-backed classroom data.</strong></p>

<p><a href="./README.md">← Project README</a>　·　<a href="./Concept%20Documentation.md">Game Concept →</a></p>

</div>

---

> [!IMPORTANT]
> This guide documents the current **Devvit Web** implementation: React + TypeScript client, Canvas 2D game engine, Hono server, and Redis storage. It is not a single-file HTML prototype.

## 🧭 System at a Glance

| Layer | Responsibility |
| :--- | :--- |
| 🖥️ **Client** | Feed card, expanded game UI, input, Canvas rendering, sound, and API client |
| 🧩 **Shared** | Deterministic game rules, textbook generation, physics, AI, and typed contracts |
| ☁️ **Server** | Hono API, Reddit identity/actions, match submissions, and Redis persistence |
| 🛠️ **Build** | Vite + `@devvit/start/vite`; emits client and server bundles |

```mermaid
flowchart LR
  subgraph Reddit["Reddit / Devvit"]
    Feed["Inline feed card"]
    Expanded["Expanded game"]
    RedditAPI["Reddit APIs"]
  end

  subgraph Client["Client · React + Canvas"]
    UI["App and HUD"]
    Engine["GameController + renderers"]
    GameApi["gameApi client"]
  end

  subgraph Server["Server · Hono"]
    Routes["/api and /internal"]
    RedditSvc["redditService"]
    Storage["storageService"]
  end

  Shared["Shared deterministic rules"]
  Redis[("Redis")]

  Feed --> Expanded --> UI
  UI --> Engine
  UI --> GameApi --> Routes
  Engine -. "physics, AI, seeded book" .-> Shared
  Routes -. "same contracts and rules" .-> Shared
  Routes --> RedditSvc --> RedditAPI
  Routes --> Storage --> Redis
```

## 🏗️ Runtime and Build

[`devvit.json`](./devvit.json) declares two post entrypoints: the inline
`default` feed card (`splash.html`) and expanded `game` view (`game.html`).
The server bundle is `dist/server/index.cjs`. Reddit user access and Redis are
enabled in the Devvit configuration; the subreddit moderator menu, daily
scheduler, and install trigger call internal server endpoints.

Vite and `@devvit/start/vite` build the client and server bundles. The local
`npm run dev` preview can run outside Reddit; `gameApi.ts` then falls back to
localStorage for local profile, grade, stamp, and Endless leaderboard data.
Those local values are a development convenience, not shared Reddit data.

### Source map

```text
src/
├── shared/       # Pure game rules, deterministic generation, types and constants
├── client/       # React views, Canvas engine, rendering, audio and API client
└── server/       # Hono routes and Reddit/Redis services
tests/            # Vitest unit and API tests
```

### Shared game logic

| Module | Responsibility |
| :--- | :--- |
| `prng.ts` | UTC date information, string hashing, seeded Mulberry32, numeric helpers |
| `textbook.ts` | Daily ten-page book and deterministic Endless page generation |
| `physics.ts` | Cutter simulation, collision response, and shot evaluation |
| `ai.ts` | Candidate search and simulated Classroom AI shots |
| `scorecard.ts` | Grades, ranks, and shareable scorecard text |
| `flairs.ts` / `stamps.ts` | Milestone eligibility and preset stamp validation |
| `types.ts` | Contracts shared by client and server |

## 🎮 Client and Simulation

`splash.tsx` renders the Reddit feed card and requests expanded mode. `App.tsx`
owns the expanded experience and calls `gameApi.ts`. `GameController.ts`
coordinates match state, pointer input, physics, and animation. Canvas renderers
draw the desk, pages, diagrams, overlays, and book cover; cached bitmaps reduce
repeated drawing work. Audio effects are synthesized with the Web Audio API.

The logical game surface is **860 × 600** pixels. The simulation uses a fixed
`1/60` second step with two physics substeps. The Canvas scales to its
container, and a portrait-phone CSS layout rotates the expanded view while
`canvasUtils.ts` maps pointer coordinates back to logical game coordinates.

### Input → shot → result

Pointer Events handle mouse and touch. Dragging away from the launch point
determines direction and power; a pull shorter than the **14 px** deadzone
cancels the shot. Launch pull is bounded by the game constants. Daily Duel
accepts input for the human player while the selected AI takes its own turn;
Pass & Play alternates local players. Endless Exam ends on a miss.

```mermaid
flowchart LR
  Aim["Drag to aim"] --> Deadzone{"Pull < 14 px?"}
  Deadzone -- Yes --> Cancel["Cancel · no turn spent"]
  Deadzone -- No --> Launch["Release sharpener"]
  Launch --> Step["Fixed-step physics"]
  Step --> Rest{"Sharpener at rest?"}
  Rest -- No --> Step
  Rest -- Yes --> Score{"Evaluate landing"}
  Score -- "Inner core" --> Direct["Direct Hit · +2 / +3"]
  Score -- "Outer overlap" --> Edge["Edge Touch · +1"]
  Score -- "Elsewhere" --> Miss["Miss · 0"]
```

### Motion, collision, and score

`stepCutterPhysics` advances position, angle, and spin at a deterministic fixed
timestep. It applies desk, dry-paper, or wet-paper friction, spine effects,
desk boundaries, and collisions against rotated obstacle rectangles. Obstacles
carry restitution values: rulers use **0.28**; rubber erasers use **0.92**.

The sharpener stops below the configured speed threshold. At rest,
`evaluateShot` checks its center against each diagram's centered inner core,
whose area is approximately **55%** of the full illustration. A core landing
is a Direct Hit (`+2`, or `+3` on Topper Exam Period); overlap with the outer
illustration within the sharpener hit radius is an Edge Touch (`+1`); all other
landings are misses.

The same simulation evaluates AI candidates and calculates replayed ghost
shots. Easy, Mid, and Hard differ in candidate budget, aim variation, target
preference, and whether rubber bank shots are considered.

## 📚 Daily Content Generation

`getUTCDateInfo` supplies the UTC ISO date and edition number. A hash of the
daily seed initializes Mulberry32, making the ten-page textbook reproducible
for that date. Subject selection uses the UTC weekday. The daily twist rotates
among Water Stain, Geometry Scale, Heavy Spine, and Topper Exam.

Pages combine five formations: **Open Page**, **Scale Shield**, **Backboard
Bank**, **Angled Ruler Bank**, and **Wet-Skid Backboard**. Endless Exam derives
each page from the date and page index, grouping progression into **Warm-up**,
**Classwork**, **Exam Mode**, and **Topper Zone**.

## 🔌 Server API

`src/server/index.ts` mounts `/api` and `/internal` Hono routes.

| Method and route | Purpose |
| :--- | :--- |
| `GET /api/init` | Current profile, grade and twist, ghost opponent, leaderboard, and page community data |
| `GET /api/page-community` | Marks and margin stamps for one validated page |
| `GET /api/leaderboard` | Daily Endless leaderboard, Class Monitor, and active-player count |
| `POST /api/duel/submit` | Save Duel ghost run and marks; lock first daily grade; update profile and flair eligibility |
| `POST /api/endless/submit` | Save Endless result and marks; update profile and leaderboard |
| `POST /api/passplay/submit` | Record a completed local Pass & Play match for profile milestones |
| `POST /api/margin-stamp` | Validate and store a preset community stamp |
| `POST /api/comment` | Post a bounded scorecard comment to the current Reddit post as the user |
| `POST /internal/menu/post-daily` | Create the daily textbook post from the moderator menu |
| `POST /internal/scheduler/daily-post` | Create at most one scheduled post per UTC day |
| `POST /internal/triggers/on-install` | Create the current day's post on install if none is recorded |

Reddit identity and side effects are isolated in `redditService.ts`. It obtains
the current user and Snoovatar, submits comments, applies subreddit flairs, and
creates the daily custom post.

## 🗃️ Redis Data and Retention

`storageService.ts` owns Redis persistence. User profiles and stats track
streaks, match totals, best scores, AI wins, and flairs.

| Key pattern | Stored data | Retention / cap |
| :--- | :--- | :--- |
| `pf:grade:{date}:{username}` | First completed Duel grade and result | 7 days |
| `pf:ghosts:{date}` | Daily Duel ghost runs | 14 days · 30 runs |
| `pf:endless:lb:{date}` + `pf:endless:meta:{date}` | Daily Endless ranks and display metadata | 14 days |
| `pf:marks:{date}:{page}` | Page marks | 14 days · 40 marks/page |
| `pf:stamps:{date}:{page}` | Community margin stamps | 14 days · 12 stamps/page |
| `pf:players:{date}` | Distinct active Reddit users | 14 days |

The first-grade rule is applied on the server: later Duel submissions return
the stored grade rather than replacing it. The daily Redditor ghost pool is
used when an eligible run exists; otherwise the game can use its Classroom AI
opponent.

## 🧪 Local Development

| Command | Purpose |
| :--- | :--- |
| `npm install` | Install dependencies |
| `npm run dev` | Start standalone browser preview |
| `npm run typecheck` | Check client, server, and test TypeScript projects |
| `npm test` | Run Vitest |
| `npm run build` | Create production bundles |
| `npm run dev:devvit` | Start a Devvit playtest |

---

<div align="center">
<sub>Deterministic rules keep every shot, rival, and daily page on the same physics.</sub>
</div>
