<div align="center">

<h1>📖 PAGE FLICK ✏️</h1>

<p><strong>A daily classroom trick-shot challenge. Flick smart. Bank cleaner. Earn your grade.</strong></p>

<p>
  <img alt="Reddit Devvit" src="https://img.shields.io/badge/BUILT%20FOR-REDDIT%20DEVVIT-FF4500?style=for-the-badge&logo=reddit&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/CLIENT-TYPESCRIPT-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/UI-REACT-149ECA?style=for-the-badge&logo=react&logoColor=white">
  <img alt="Canvas 2D" src="https://img.shields.io/badge/ENGINE-CANVAS%202D-5B8068?style=for-the-badge">
</p>

<p><em>Built for Reddit's Game of the Day Hackathon 2026 by<br><strong>Squirtle Squad (Collision Mob)</strong></em></p>

<p>
  <a href="#-the-shot">How to play</a> ·
  <a href="#-choose-your-challenge">Game modes</a> ·
  <a href="#-daily-desk-conditions">Daily twists</a> ·
  <a href="#-the-reddit-classroom">Reddit features</a> ·
  <a href="#-run-it-locally">Development</a>
</p>

</div>

---

> [!NOTE]
> Every UTC edition is a shared textbook: the same daily seed, twist, and page puzzle for the whole class.

## 🎯 The Shot

Open the textbook from its Reddit feed card. Press and drag on the desk to aim and set power, then release to flick. Pulling less than **14 px** cancels the shot without spending a turn.

| Landing | Grade | What counts |
| :--- | :---: | :--- |
| 🎯 **Direct Hit** | **+2** · **+3 on Topper Exam Period** | The sharpener settles inside the illustration's inner 55%-area core. |
| 🟨 **Edge Touch** | **+1** | The sharpener overlaps the illustration's outer frame. |
| 💨 **Miss** | **0** | Misses pass or end the turn by mode; a preset margin stamp can be left for later players. |

<details>
<summary><strong>📱 Playing on a phone?</strong></summary>

On portrait phones, the expanded game rotates into a full-screen landscape layout. Touch coordinates are remapped to the game canvas.

</details>

## 🏁 Choose Your Challenge

| Mode | The challenge | Your classroom legacy |
| :--- | :--- | :--- |
| 📚 **Daily Textbook Duel** | A shared, UTC-seeded ten-page book against a selectable Classroom AI. A Redditor ghost run can step in when one is available. | Your first completed Duel of the UTC day locks your **Official Daily Grade**. Rematches stay open. |
| ♾️ **Endless Exam** | An infinite run through **Warm-up → Classwork → Exam Mode → Topper Zone**. One miss ends the run. | Climb today's subreddit leaderboard and claim **Class Monitor**. |
| 👫 **Pass & Play** | A local two-player tabletop duel on one device. | Challenge the person next to you—no matchmaking required. |

### 🧠 Pick Your Rival

| Level | Persona | Shot personality |
| :---: | :--- | :--- |
| EASY | 📖 **Front Bencher** | Straight-shot attempts with wider aim variation. |
| MID | 📐 **Class Topper** | Balanced precision and occasional rubber banks. |
| HARD | 👑 **Backbencher** | Simulates more candidates, reads wet-paper glide, and hunts direct hits and bank shots. |

All three rivals use the same deterministic physics simulation as the player.

## 🧭 Daily Desk Conditions

The UTC edition rotates one deterministic physics twist. Five page formations combine with those conditions to make new routes.

| Period | What changes |
| :--- | :--- |
| 💧 **Water Stain** | Wet-paper friction is `0.984` vs. `0.925` on dry paper, so the sharpener glides farther. |
| 📐 **Geometry Scale** | Angled wooden rulers and side rubbers open Carrom-style bank routes. |
| 📕 **Heavy Spine** | The stronger, wider binding crease bends cross-page shots toward the gutter. |
| 📝 **Topper Exam** | Guarded scale and backboard puzzles dominate; Direct Hits are worth `+3`. |

<p align="center">
  <strong>OPEN PAGE</strong>　→　<strong>SCALE SHIELD</strong>　→　<strong>BACKBOARD BANK</strong><br>
  ↘　<strong>ANGLED RULER BANK</strong>　→　<strong>WET-SKID BACKBOARD</strong>
</p>

## 🧡 The Reddit Classroom

| Feature | What it brings to the desk |
| :--- | :--- |
| 👤 **Reddit identity** | `reddit.getCurrentUser()` and Snoovatar URLs power player identity and avatars. |
| 👻 **Ghost runs** | Daily Duel runs are saved in Redis and can become another player's asynchronous opponent. |
| 🏆 **Endless leaderboard** | Daily scores rank players and put the current #1 on the cover as **Today's Class Monitor**. |
| 📝 **Official Daily Grade** | The first completed Daily Duel grade is saved for each Redditor and UTC day. |
| ✏️ **Margin stamps** | Five preset doodles and page marks decorate the shared edition for later players. |
| 🏷️ **Subreddit flairs** | Milestones award Front Bencher, 3-Day Attendance, Class Topper, and Backbencher. |
| 💬 **Scorecard comments** | `reddit.submitComment` posts a spoiler-free result and thread challenge as the user, with a copy fallback. |
| 🗓️ **Daily posts** | A UTC-midnight scheduler, moderator menu action, and install trigger create the daily textbook post. |

## 🗺️ Under the Cover

```text
Page-Flick/
├── devvit.json                     # Feed/game entrypoints, permissions and daily automation
├── src/
│   ├── shared/                     # Seeded textbook, physics, AI, rules and API types
│   ├── client/                     # React views, Canvas game engine, rendering and audio
│   └── server/                     # Hono API, Reddit integration and Redis persistence
└── tests/                           # Vitest unit and API tests
```

<p align="center">
  <a href="./Technical%20Documentation.md"><strong>⚙️ Technical Documentation</strong></a>
  &nbsp;·&nbsp;
  <a href="./Concept%20Documentation.md"><strong>🎨 Game Concept</strong></a>
</p>

## 🚀 Run It Locally

### Requirements

- Node.js `>=24.0.0` (the version range declared in `package.json`)
- Devvit CLI and a Reddit developer account for Reddit playtesting and uploads

### Install, play, verify

```bash
npm install
npm run dev          # Standalone browser preview with localStorage fallback
npm run typecheck    # Client, server and test TypeScript projects
npm test             # Vitest suite
npm run build        # Production client and server bundles
```

### Take it to Reddit

```bash
npx devvit playtest
npx devvit upload
npx devvit install r/<YourSubredditName>
```

`npm run dev:devvit` is also available as a playtest shortcut. Follow the relevant hackathon or deployment instructions before installing or publishing a build.

---

<div align="center">
<sub>Built with pencil shavings, deterministic physics, and a suspiciously bouncy eraser. ✏️📐</sub>
</div>
