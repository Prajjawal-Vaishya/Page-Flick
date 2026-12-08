# Page Flick ✏️📖

**Page Flick** is a classroom trick-shot game built natively for Reddit with **Devvit Web**. Flick a pencil sharpener across an open textbook, bank shots off rulers and bouncy rubbers, account for wet-paper glide and the heavy binding, and earn your **Official Daily Grade**.

Built for **Reddit's Game of the Day Hackathon 2026** by **Squirtle Squad (Collision Mob)**.

## How to Play

1. Select **Open Textbook** on the Reddit feed card to open the full game.
2. Press and drag on the desk to aim and set power, then release to flick. A drag of less than `14px` cancels the shot without using a turn.
3. Land the sharpener on a page illustration:
   - **Direct Hit:** the sharpener settles inside the illustration's inner 55%-area core for `+2` points (`+3` during Topper Exam Period).
   - **Edge Touch:** the sharpener overlaps the illustration's outer frame for `+1` point.
   - **Miss:** `0` points. In Daily Duel and Endless Exam, a miss lets you leave a preset margin stamp for later players.

On portrait phones, the expanded game rotates into a landscape layout and maps touch coordinates back to the game canvas.

## Game Modes

- **Daily Textbook Duel:** Play a shared, UTC-seeded 10-page textbook against a selectable Classroom AI. The server may also provide a Redditor's recorded ghost run from the current day; when there is no suitable run, the opponent falls back to Classroom AI. Your first completed duel of the UTC day locks your Official Daily Grade. Rematches remain available.
- **Endless Exam:** Play an infinite sequence of escalating pages across **Warm-up**, **Classwork**, **Exam Mode**, and **Topper Zone**. A miss ends the run. Scores compete for the daily subreddit leaderboard and **Today's Class Monitor**.
- **Pass & Play:** Take turns in a local two-player match on one device.

### Classroom AI Ladder

| Difficulty | Opponent | Style |
| --- | --- | --- |
| Easy | 📖 **Front Bencher** | Favors straight shots and wider aim variation. |
| Mid | 📐 **Class Topper** | Balances precision with occasional rubber bank shots. |
| Hard | 👑 **Backbencher** | Searches a larger shot set, accounts for wet paper and obstacles, and favors direct hits and bank shots. |

The AI evaluates candidate trajectories through the same deterministic physics simulation used by gameplay.

## Daily Twists and Page Formations

The textbook and twist are seeded by the UTC date, so players on the same edition share the same daily setup.

- 💧 **Water Stain Period:** Wet zones use paper friction `0.984` rather than dry-paper friction `0.925`, allowing longer glides.
- 📐 **Geometry Scale Period:** Angled wooden rulers and side rubbers create bank-shot routes.
- 📕 **Heavy Spine Period:** A stronger, wider center crease bends trajectories toward the binding.
- 📝 **Topper Exam Period:** Backboard and scale-shield puzzles dominate; Direct Hits are worth `+3`.

Five deterministic formations build on those twists: **Open Page**, **Scale Shield**, **Backboard Bank**, **Angled Ruler Bank**, and **Wet-Skid Backboard**.

## Reddit Features

- **Reddit identity and avatars:** Uses `reddit.getCurrentUser()` and Snoovatar URLs for player identity.
- **Ghost runs and leaderboard:** Stores daily Duel runs and Endless scores in Redis; the current top Endless player appears as **Today's Class Monitor**.
- **Official grades:** Saves each Redditor's first completed Daily Duel grade per UTC day.
- **Community margin stamps:** Choose from five preset doodles after a miss. Stamps and page marks are stored per edition and page for other players.
- **User flairs:** Awards and applies subreddit flairs for milestones:
  - `📖 Front Bencher` — complete a match
  - `🔥 3-Day Attendance` — maintain a three-day UTC play streak
  - `📐 Class Topper` — reach Page 5+ in Endless Exam or defeat Mid AI
  - `👑 Backbencher` — reach Page 10+ in Endless Exam or defeat Hard AI
- **Scorecard comments:** Posts a spoiler-free scorecard and thread challenge with `reddit.submitComment` as the user. If direct posting is unavailable, the UI offers a copy fallback.
- **Daily post automation:** A UTC-midnight Devvit scheduler creates the daily textbook post. Moderators can also publish one from the subreddit menu; an install trigger can create the current day's post if one has not been made.

## Project Structure

```text
├── devvit.json                     # Devvit entrypoints, permissions, menu, scheduler and install trigger
├── src/
│   ├── shared/                     # Deterministic game rules, physics, data contracts and generators
│   ├── client/                     # React feed card, expanded UI, canvas engine and API client
│   └── server/                     # Hono routes and Reddit/Redis services
└── tests/                           # Vitest unit and API tests
```

See [Technical Documentation](./Technical%20Documentation.md) for runtime, API, physics, and storage details, and [Concept Documentation](./Concept%20Documentation.md) for the player experience and design.

## Local Development

### Requirements

- Node.js `>=24.0.0` (as declared in `package.json`)
- Devvit CLI and a Reddit developer account for Reddit playtesting and uploads

### Setup and checks

```bash
npm install
npm run dev          # Standalone browser preview; uses localStorage fallback
npm run typecheck    # Client, server and test TypeScript projects
npm test             # Vitest suite
npm run build        # Production client and server bundles
```

### Reddit playtest and upload

```bash
npx devvit playtest
npx devvit upload
npx devvit install r/<YourSubredditName>
```

The package also provides `npm run dev:devvit` as a playtest shortcut. Follow the hackathon or deployment instructions for the target subreddit before installing or publishing a build.
