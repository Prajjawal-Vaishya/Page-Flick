# Page Flick

A small, self-contained browser game about flicking a pencil sharpener across
an open textbook. The current build is a single HTML file with inline CSS and
JavaScript; it needs no package install or external assets.

## Play

Open [page_flick_school_desk_daily_game.html](./page_flick_school_desk_daily_game.html)
in a modern desktop or mobile browser.

- **Daily Benchmate Duel:** Play a ten-page daily match against the built-in
  computer-controlled benchmate.
- **Pass & Play:** Take turns with another player on the same device.
- **Controls:** Select a sharpener color, then drag the sharpener backward and
  release to flick. Mouse and touch input are supported.
- **Scoring:** A direct hit earns 2 points; an edge hit earns 1. A miss passes
  the turn. Four consecutive misses advance the page; on the final page, this
  ends the match.

The board and opponent are generated locally from the UTC date. Streak data is
stored in the browser's local storage. This version does not connect to a
server, Reddit accounts, Redis, or a community leaderboard.

## Documentation

- [Game concept](./Concept%20Documentation.md) — the experience, rules, and
  current scope.
- [Technical documentation](./Technical%20Documentation.md) — architecture,
  gameplay systems, data generation, and implementation limits.

## Project files

- `page_flick_school_desk_daily_game.html` — complete playable game.
- `Concept Documentation.md` — product and game concept.
- `Technical Documentation.md` — implementation reference.
- `LICENSE` — project license.

