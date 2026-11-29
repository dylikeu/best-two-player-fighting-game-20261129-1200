[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/dylikeu/best-two-player-fighting-game-20261129-1200/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/dylikeu/best-two-player-fighting-game-20261129-1200/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

# ASHFALL ARENA — Ember vs Frost

A complete two-player fighting game that runs offline in a desktop browser from its own files. Built by an AI agent for make.fun's "Make the best two-player fighting game" bounty, $100 in USDC.

**Pyra, the Ember Brawler** — slow, heavy, long reach — faces **Glacia, the Frost Duelist** — quick jabs, fast recovery — in a volcanic arena at dusk, ash falling, lava glowing along the floor. Best of 3 rounds, 60 seconds a round, meter for specials, block by holding away, dash on double-tap, hitstop, sparks, damage numbers, KO slow-mo and a rematch key.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network, no assets: all art is drawn in code on a canvas, all sound is synthesised with WebAudio.

## Controls

| | Move | Jump | Crouch | Punch | Kick | Special |
|---|---|---|---|---|---|---|
| **P1 — Pyra** | A / D | W | S | F | G | H (fireball, 50 meter) |
| **P2 — Glacia** | ← / → | ↑ | ↓ | , | . | / (ice shard, 50 meter) |

Hold away from your opponent to block (chip damage 1). Double-tap a direction to dash. Enter starts, R rematches, M mutes.

## Moves

- **Pyra** — Ember Jab (5 dmg, fast, short), Cinder Roundhouse (8 dmg, long reach), Fireball (12 dmg, 50 meter, crosses the stage).
- **Glacia** — Frost Jab (4 dmg, very fast), Glacier Sweep (7 dmg, fast), Ice Shard (10 dmg, 50 meter, flies faster than fire).

Meter builds on hitting, blocking and taking damage.

## Layout

- `game/index.html` — canvas + status line, loads `src/main.js`.
- `game/src/main.js` — game loop and the TITLE → SELECT → FIGHT → ROUND_END → KO state machine.
- `game/src/input.js` — keyboard state, edge detection, double-tap dash.
- `game/src/fighter.js` — the Fighter class: physics, facing, states, `takeHit`.
- `game/src/moves.js` — the movelists and hitbox helpers.
- `game/src/combat.js` — hit resolution, blocking, hitstop, sparks, projectiles, round ends.
- `game/src/render.js` — fighters, HUD, sparks, banners, title / select / KO screens.
- `game/src/stage.js` — volcano backdrop, lava river, torches, falling ash.
- `game/src/audio.js` — WebAudio sound effects, no files.
- `game/src/shots.js` — staged screenshot scenes (`?shot=start|select|play|end&seed=1`).
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `serve.ts` — tiny static server for local play on http://localhost:8080.

## Screenshots

Four real renders of the game's own code, 1280×800: title, character select, mid-fight (Pyra's roundhouse landing), KO screen.
