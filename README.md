# Page Flick

A nostalgic school-desk daily physics arcade game built for **Reddit Devvit Web** (`React + TypeScript + HTML5 2D Canvas + Hono + Redis`).

Flick a plastic pencil sharpener across a wooden school desk onto an open textbook's illustrations to score and flip the page—hit the inner 55% core for **Direct Hit (+2)**, graze the outer frame for **Edge Touch (+1)**, or miss and pass the turn.

## Features

### Game Modes
- **Daily Benchmate Duel (Async 2P):** Shared 10-page UTC-seeded daily textbook against a real Redditor's recorded ghost run from today (or `Class_Monitor` bot if you're first in class today).
- **Endless Exam (Solo High-Score):** Infinite UTC-seeded textbook escalating across 4 tiers (**Warm-up**, **Classwork**, **Exam Mode**, **Topper Zone**) with sudden death on first miss and a daily subreddit leaderboard.
- **Pass & Play (Local 2P):** Turn-by-turn 10-page duel on one shared screen.

### Native Reddit Connect Integrations
- **Real Redditors on the Desk (`reddit.getCurrentUser()` + Snoovatars):** Displays real `u/username` handles and Snoovatar avatars for both players in the HUD and end card, and stamps the current `#1` Endless player's username directly onto the closed textbook front cover as **Today's Class Monitor**.
- **One-Tap Native Commenting (`reddit.submitComment`):** Posts your spoiler-free scorecard directly into the Reddit post thread (`runAs: 'USER'`) alongside a dynamic **Challenge the Thread** line (e.g. `Beat my 14 pts on Page 7's Microscope!`).
- **Auto-Awarded Subreddit Flairs (`reddit.setUserFlair`):** Automatically unlocks and applies subreddit user flairs on milestones:
  - `✏️ Backbencher` — First completed match
  - `🔥 3-Day Streak` — Play 3 days in a row
  - `🏆 School Topper` — Clear Page 10+ in Endless Exam
- **Class Margin Stamps (Community Presence):** When a player misses on a page, they can tap one of 4 quick pencil stamps (`"Watch the eraser!"`, `"Rigged spine!"`, `"Pure luck"`, `"Too fast"`) saved to Redis (`pf:stamps:{YYYY-MM-DD}:{pageIndex}`). Subsequent Redditors see `u/username: "Watch the eraser!"` doodled faintly in the page margin.

## Project Structure

```text
├── devvit.json                  # Devvit Web entrypoints, server bundle, scheduler, menu & Reddit permissions
├── vite.config.ts               # Vite + React + @devvit/start/vite build configuration
├── src/
│   ├── shared/                  # Pure isomorphic modules (types, PRNG, physics, textbook, flairs, stamps, scorecard)
│   ├── server/                  # Devvit Web Hono API routes + Reddit/Redis services
│   └── client/                  # React UI overlays, Canvas engine/renderers, Web Audio synth, and Feed Splash
└── tests/                       # Vitest unit and server API tests
```

## Development & Verification

```bash
npm install
npm run typecheck   # Type-checks client, server, and test tsconfigs
npm test            # Runs Vitest suite
npm run build       # Builds dist/client and dist/server via @devvit/start/vite
npm run dev         # Local standalone browser preview (with localStorage fallback)
npm run dev:devvit  # Runs Devvit playtest against your dev subreddit
```
