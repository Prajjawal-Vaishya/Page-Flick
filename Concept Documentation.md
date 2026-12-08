# Page Flick — Game Concept

## Overview

**Page Flick** turns a familiar classroom desk into a daily trick-shot
challenge. Players pull back a plastic pencil sharpener and flick it across an
open textbook, aiming for its illustrations while navigating rulers, rubber
erasers, water stains, and the binding crease.

| Aspect | Design |
| --- | --- |
| Genre | Casual physics arcade |
| Platform | Reddit, built with Devvit Web |
| Modes | Daily Duel, Endless Exam, and local Pass & Play |
| Input | Pointer and touch |
| Daily board | Ten deterministic textbook pages, shared by UTC edition |

## Player experience

The game pairs tactile flicking with the visual language of a school notebook:
paper diagrams, pencil marks, playful classroom personas, and a book that
changes from open pages to a leaderboard cover. A shot is easy to understand,
but power, friction, obstacle angles, and the spine make the route matter.

The core loop is:

1. Open the day's textbook from its Reddit feed card.
2. Choose a mode and, for Daily Duel, an AI difficulty.
3. Pull back on the desk to aim and set power; release to flick.
4. Score on an illustration, or miss and pass/finish the turn according to
   the mode.
5. Continue through the pages, then review the grade, scorecard, leaderboard,
   and optional community interactions.

### Shot outcomes

| Outcome | Points | Result |
| --- | ---: | --- |
| Direct Hit | 2, or 3 during Topper Exam Period | The sharpener settles in the inner 55%-area illustration core. |
| Edge Touch | 1 | The sharpener overlaps the outer illustration. |
| Miss | 0 | The shot lands elsewhere; players can leave a preset margin stamp on supported Reddit sessions. |

A pull shorter than `14px` cancels without spending a shot. On portrait
phones, the expanded experience rotates to landscape while keeping touch input
aligned with the game surface.

## Game modes

### Daily Textbook Duel

The daily Duel uses the same ten-page, UTC-seeded edition for everyone. Pick
Easy, Mid, or Hard Classroom AI. When an eligible Redditor ghost run is
available, it can provide the opponent's recorded shots; otherwise the game
uses the Classroom AI. This is asynchronous competition, not live matchmaking.

The first completed Duel submitted during a UTC day locks the player's
**Official Daily Grade** on the book and scorecard. The grade is one of `A+`,
`A`, `B`, `C`, or `Detention`. Players can still replay the edition, but later
results do not replace that official grade.

### Endless Exam

Endless Exam generates a new deterministic page as the run progresses. Its
four stages are **Warm-up**, **Classwork**, **Exam Mode**, and **Topper Zone**.
A miss ends the run; players compare their score and furthest page on the
daily subreddit leaderboard. The highest-ranked player is **Today's Class
Monitor**.

### Pass & Play

Two players take turns on one device in a local tabletop duel. It uses the
ten-page format without online matchmaking.

### Classroom AI ladder

- **📖 Front Bencher (Easy):** takes straight-shot approaches with broader aim
  variation.
- **📐 Class Topper (Mid):** balances accuracy with occasional rubber banks.
- **👑 Backbencher (Hard):** searches more candidate shots, accounts for wet
  paper, and pursues direct hits and bank routes.

The personas are expressed through shot selection and variation, not different
physics: all simulated shots use the same game model.

## Daily puzzle design

Each UTC edition combines a rotating **Daily Period Twist** with one of five
page formations. The twist changes the routes and surfaces players must read:

- **Water Stain Period:** wet patches reduce friction and reward more measured
  flicks.
- **Geometry Scale Period:** angled scales and rubbers encourage bank shots.
- **Heavy Spine Period:** a stronger, wider gutter crease pulls cross-page
  shots toward the binding.
- **Topper Exam Period:** guarded backboard puzzles feature more prominently,
  and Direct Hits score an extra point.

The formations introduce different spatial problems: **Open Page** teaches
the basic target, **Scale Shield** blocks direct approaches, **Backboard Bank**
rewards rebounds, **Angled Ruler Bank** makes the side route important, and
**Wet-Skid Backboard** combines obstacles with slippery approach lanes.

The daily subject, page layouts, and obstacle positions are generated
deterministically from the UTC edition, so the challenge is shared rather than
randomized separately for each player.

## Community loop

Reddit features make individual runs part of a shared classroom:

- Recorded Duel runs can appear as ghost opponents for other players.
- Endless results populate the daily leaderboard and identify the Class
  Monitor.
- A first completed Duel locks a shareable Official Daily Grade.
- After a miss, players can select from five preset margin stamps. Community
  marks and stamps decorate the page for subsequent players.
- Milestone flairs reward match completion, attendance streaks, Endless
  progress, and defeating higher AI levels.
- A one-tap scorecard can post a spoiler-free result and challenge to the
  current Reddit thread.
- A UTC scheduler, install trigger, and moderator menu support daily textbook
  post creation.

These features complement the tactile solo play; they do not turn the game
into real-time multiplayer. Pass & Play remains local, and Reddit-dependent
features require an appropriate Reddit session.
