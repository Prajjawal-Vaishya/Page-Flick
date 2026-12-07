# Page Flick — Technical Documentation

This document describes the implementation in
[page_flick_school_desk_daily_game.html](./page_flick_school_desk_daily_game.html).
It documents the current standalone build, not planned Devvit or backend
features.

## Project structure and runtime

The game is a single HTML document:

- HTML defines the HUD, menu, result card, and canvas.
- Inline CSS provides the visual theme and responsive layout.
- An inline strict-mode JavaScript closure contains the game state, daily data
  service, physics, drawing, sound, and event handlers.

There is no package manifest, build step, external font, image, or audio
dependency. Open the HTML file directly in a modern browser to run it. The
browser needs Canvas 2D and Pointer Events. Sound uses Web Audio API when
available and is unlocked after a user gesture.

## Runtime architecture

The implementation is divided into these cooperating systems:

1. **Constants and geometry** define the logical canvas, book, launch rail,
   sharpener, and selectable colors.
2. **Daily service** creates the date-specific textbook, tracks local streak
   data, assigns a rank, and formats the shareable comment.
3. **Sound engine** synthesizes game sounds with the Web Audio API.
4. **Physics and shot evaluation** move the sharpener, handle eraser collisions,
   and classify each resting shot.
5. **Canvas renderer** draws the desk, book, diagrams, marks, sharpener, stamps,
   and page-flip animation.
6. **Game controller and UI handlers** manage turns, modes, HUD updates, result
   display, and clipboard actions.
7. **Animation and input loop** run the fixed-step simulation, resize the
   canvas, and handle mouse and touch through Pointer Events.

## Coordinates and rendering

The game uses a logical canvas of **860 × 600** pixels. The open book occupies
`x: 78`, `y: 34`, `w: 704`, and `h: 416`; the launch position is at `y: 522`.
Physics is advanced at a fixed `1 / 60` second step. Rendering scales the
canvas to fit its stage while preserving the logical aspect ratio and caps
device-pixel ratio at 2.

The desk and textbook illustrations are drawn with Canvas 2D paths and
gradients. Faux textbook text, diagrams, obstacle positions, and decorative
classroom marks are composed for each generated page. Marks made by players
during a match are kept separately in in-memory session state.

## Input and match state

The top-level screen state is `start`, `playing`, or `end`. During play, the
phase is one of `aim`, `ai_aim`, `sliding`, `stamp`, or `flipping`.

Pointer input works with mouse and touch:

- A player can grab the sharpener or press within the lower launch area.
- Pressing elsewhere along that area repositions the sharpener horizontally.
- Dragging backward sets the pull vector; releasing launches the shot.
- Pull distance is clamped between 16 and 128 logical pixels.
- Pulling forward onto the book is rejected.

The daily duel's second player is a local AI. Pass & Play instead enables
pointer input for both players. A hit leaves the active player in turn; a miss
switches to the other player. Four consecutive misses advance the page.

## Physics and scoring

Each fixed step updates position and rotation, applies surface friction,
handles the textbook spine and desk boundaries, and checks for rotated eraser
collisions. Eraser collisions use a restitution value of `0.72`. Motion stops
when the remaining speed falls below `0.17` logical pixels per step.

When the sharpener stops, the result is checked against every diagram on the
page:

- **Direct:** the sharpener center lies inside a diagram rectangle; scores 2.
- **Edge:** the center is outside, but within the sharpener's `15.5` pixel hit
  radius of a diagram rectangle; scores 1.
- **Miss:** neither condition is met; scores 0.

The simulation runs in a `requestAnimationFrame` loop. Frame time is capped
before accumulating fixed simulation steps to limit large updates after a
stalled frame.

## Daily content generation

The daily board uses the UTC date in ISO format. `hashString` hashes the
`pageflick-daily-{date}` seed, and `mulberry32` supplies the deterministic
random values used to select and place diagrams, obstacles, faux text, and
decorative marks. The subject is selected from a seven-subject list using the
UTC weekday.

The twelve-item diagram catalog is shuffled and consumed across ten pages.
Target size and obstacle placement follow a fixed progression from a large
single target on page 1 to two small guarded targets on page 10.

The benchmate is selected from a built-in roster. Its skill and a separate
date-derived seed guide a local shot-planning function that aims using the
same physics routine. There is no network request for another player's run.

## Local persistence, rank, and sharing

The game reads and writes `pageflick_streak_v1` in browser `localStorage`. The
stored object contains `streak`, `lastDay`, and `bestScore`. A completion is
recorded when a Daily Benchmate Duel ends; streak continuity is calculated
using UTC dates. Storage failures are tolerated, so streak data may not persist
in restricted browser contexts.

Rank is derived from Player 1's score:

| Score | Rank |
| ---: | --- |
| 14 or more | School Topper |
| 10–13 | Class Monitor |
| 6–9 | Front Bencher |
| 0–5 | Backbencher |

The share action builds a text comment containing the subject, date, scores,
rank, and page outcome squares. It uses the Clipboard API when available and
falls back to a temporary text area for restricted webviews.

## Audio

`SoundEngine` creates slide, page-flip, hit, miss, eraser-bounce, and school-bell
effects with oscillators, filters, and generated noise buffers. No audio files
are downloaded.

## Integration limits

The source contains comments marking possible Devvit API integration points,
but the current implementation does not call an API. Daily content, opponent
behavior, marks, and streaks are client-side. There is no Redis integration,
server, real-time or asynchronous network opponent, community leaderboard, or
scheduled post workflow in this repository.
