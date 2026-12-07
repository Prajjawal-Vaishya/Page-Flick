# Page Flick — Game Concept

## Overview

**Page Flick** is a short, tactile arcade game inspired by flicking a pencil
sharpener across a school desk. Players aim at illustrations in an open
textbook, score points for accurate hits, and work through a shared ten-page
daily board.

| Aspect | Current build |
| --- | --- |
| Genre | Casual physics / arcade |
| Platform | Standalone HTML game, designed to suit a Reddit-style webview |
| Players | One player versus a local AI, or two players on one device |
| Match length | Ten pages |
| Input | Mouse or touch |

## The player experience

The desk, open textbook, pencil, erasers, and plastic sharpeners create a
familiar classroom setting. A player chooses a sharpener color, pulls it
backward, and releases to flick it toward a diagram. Movement, friction,
collisions, stamps, page turns, and synthesized sound make each shot feel
tactile.

The main loop is:

1. Choose a sharpener color and a game mode.
2. Aim from the wooden launch area by dragging the sharpener backward.
3. Release to flick it across the desk and textbook.
4. Score on a direct or edge hit, or pass the turn after a miss.
5. Continue until the ten-page match is complete.

### Scoring and turns

| Outcome | Points | What happens |
| --- | ---: | --- |
| Direct hit | 2 | The page turns and the same player shoots again. |
| Edge hit | 1 | The page turns and the same player shoots again. |
| Miss | 0 | The turn passes to the other player. |

Four consecutive misses force the page to advance. On the final page, a page
advance ends the match.

## Game modes

### Daily Benchmate Duel

One player competes against a named, computer-controlled benchmate. The
benchmate's choices and shot plan are calculated in the game; this is not a
live match against another Reddit user or a replay of a submitted run.

### Pass & Play

Two people take turns using the same device. The game labels turns as Player 1
and Player 2.

## Daily textbook

The current UTC date seeds the generated board, so players using the same
version of the game on the same UTC day receive the same daily textbook setup.
The subject rotates by UTC weekday. Each book contains ten spreads assembled
from a catalog of twelve textbook-style diagrams.

Targets become smaller and more guarded as the match progresses:

- Pages 1–3 introduce one large or medium diagram.
- Pages 4–5 use smaller targets; an eraser first appears on page 5.
- Pages 6–7 offer two targets; page 7 also has an eraser.
- Pages 8–9 use small corner targets guarded by an eraser.
- Page 10 presents two small targets and two erasers.

Text lines, margin notes, and faint classroom marks are generated locally as
part of the illustration. The marks are decorative seed-based details, not
shots submitted by a real community.

## Results and replay

The result card shows both players' scores and hit counts, a ten-cell page
scorecard, and a rank based on Player 1's score. Players can copy a formatted
score summary for sharing, start a rematch, or switch modes.

## Product boundaries

This repository currently contains a standalone client-side game. It does not
include live online matchmaking, real opponent replays, community-submitted
marks, a leaderboard, an endless mode, scheduled Reddit posts, or server-side
account and streak storage. Those ideas would require additional product and
backend work; they are not features of the current build.
