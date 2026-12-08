<div align="center">

<h1>🎨 Page Flick · Game Concept</h1>

<p><strong>A school desk. An open textbook. One perfect bank shot.</strong></p>

<p><a href="./README.md">← Project README</a>　·　<a href="./Technical%20Documentation.md">Technical Guide →</a></p>

</div>

---

## 📖 The Big Idea

**Page Flick** turns a familiar classroom desk into a daily trick-shot
challenge. Pull back a plastic pencil sharpener and flick it across an open
textbook, steering around rulers, rubber erasers, water stains, and the binding
crease.

| 🕹️ Genre | 📍 Platform | 🧑‍🤝‍🧑 Modes | 📅 Daily board |
| :--- | :--- | :--- | :--- |
| Casual physics arcade | Reddit · Devvit Web | Daily Duel, Endless Exam, Pass & Play | 10 shared UTC-seeded pages |

> **Design promise:** one-touch-to-learn flicking, with enough physics and
> puzzle variety to make every page feel like a new classroom challenge.

## 🔁 The Player Loop

```mermaid
flowchart LR
  Open["Open today's book"] --> Mode{"Choose a mode"}
  Mode --> Duel["Daily Duel"]
  Mode --> Endless["Endless Exam"]
  Mode --> Local["Pass & Play"]
  Duel --> Aim["Pull back and aim"]
  Endless --> Aim
  Local --> Aim
  Aim --> Shot["Release the sharpener"]
  Shot --> Landing{"Where does it land?"}
  Landing -- "Inner core" --> Direct["Direct Hit · +2 / +3"]
  Landing -- "Outer frame" --> Edge["Edge Touch · +1"]
  Landing -- "Miss" --> Miss["Miss · 0"]
  Direct --> Next["Turn / page / result"]
  Edge --> Next
  Miss --> Stamp["Optional margin stamp"]
  Stamp --> Next
  Next --> Aim
```

### ✨ The moment of impact

| Outcome | Score | Feeling |
| :--- | :---: | :--- |
| 🎯 **Direct Hit** | **+2** · **+3 on Topper Exam Period** | The sharpener settles inside the illustration's inner 55%-area core. |
| 🟨 **Edge Touch** | **+1** | A satisfying graze along the illustration frame. |
| 💨 **Miss** | **0** | The page wins this round; leave a preset doodle for the next player. |

A pull shorter than **14 px** cancels without spending a shot. The tactile
design comes from momentum, friction, spin, bouncing stationery, page turns,
and synthesized sound—not from complicated controls.

## 🏫 Three Ways to Play

| Mode | The session | The payoff |
| :--- | :--- | :--- |
| 📚 **Daily Textbook Duel** | Face a selected Classroom AI on today's shared ten-page edition. A Redditor ghost run can provide an asynchronous rival when available. | Your first completed Duel submitted that UTC day locks your **Official Daily Grade**: `A+`, `A`, `B`, `C`, or `Detention`. Play again without changing the grade. |
| ♾️ **Endless Exam** | Push through generated pages and four escalating stages: **Warm-up → Classwork → Exam Mode → Topper Zone**. A miss ends the run. | Chase today's leaderboard and become **Class Monitor**. |
| 👫 **Pass & Play** | Two players alternate turns on the same device. | A quick, local tabletop duel—no online matchmaking needed. |

### 🧠 The Classroom AI Ladder

| Rank | Persona | Personality |
| :--- | :--- | :--- |
| EASY · 📖 | **Front Bencher** | Tries straight shots; broad aim variation keeps the game forgiving. |
| MID · 📐 | **Class Topper** | Balances precision with occasional rubber-bank geometry. |
| HARD · 👑 | **Backbencher** | Searches a broader set of shots, accounts for wet paper, and pursues direct hits and banks. |

The personalities come from shot planning and variation, not separate physics:
the player, AI, and ghost replays share the same simulation.

## 🌦️ The Desk Changes Every Day

Each UTC edition pairs a deterministic twist with five formations. Because the
daily setup is seeded, players solve the same board rather than a separately
randomized one.

| Daily period | The classroom twist |
| :--- | :--- |
| 💧 **Water Stain** | Wet patches reduce friction and reward more measured flicks. |
| 📐 **Geometry Scale** | Angled scales and side rubbers open bank-shot paths. |
| 📕 **Heavy Spine** | The binding crease pulls cross-page trajectories toward the gutter. |
| 📝 **Topper Exam** | Guarded scale/backboard puzzles feature prominently; Direct Hits gain a point. |

| Formation | Puzzle idea |
| :--- | :--- |
| **Open Page** | Learn the line to the target. |
| **Scale Shield** | A ruler blocks the easy direct approach. |
| **Backboard Bank** | Rebound off a bouncy rubber to reach the illustration. |
| **Angled Ruler Bank** | Read the diagonal obstacle and route around it. |
| **Wet-Skid Backboard** | Combine wet lanes, guarded targets, and rebound angles. |

## 🧡 A Shared Classroom on Reddit

```mermaid
flowchart LR
  Player["Player completes a run"] --> Duel["Duel ghost run"]
  Player --> Endless["Endless score"]
  Player --> Mark["Page mark / margin stamp"]
  Duel --> NextPlayer["Next players"]
  Endless --> Cover["Daily leaderboard + Class Monitor"]
  Mark --> NextPlayer
  NextPlayer --> Book["A more lived-in shared textbook"]
  Cover --> Book
```

- **Ghost rivals** let a player's recorded Duel shots become another player's
  asynchronous opponent.
- **Endless rankings** surface the daily leaderboard leader on the book cover.
- **Community marks and stamps** add classroom personality to pages for later
  players.
- **Milestone flairs** recognize attendance, match completion, and advanced
  AI or Endless achievements.
- **Scorecard comments** carry a spoiler-free result and challenge into the
  current Reddit thread.
- **Daily post automation** gives the subreddit a fresh textbook through the
  UTC scheduler, moderator menu, or install trigger.

> **Not real-time multiplayer:** Daily Duel uses AI or recorded ghost runs;
> Pass & Play stays local. Reddit-dependent features require an appropriate
> Reddit session.

---

<div align="center">
<sub>Make the shot. Leave your mark. See you next period. 📖✏️</sub>
</div>
