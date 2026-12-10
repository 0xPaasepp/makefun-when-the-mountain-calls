# When the Mountain Calls — an ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/0xPaasepp/makefun-when-the-mountain-calls/rank.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/0xPaasepp/makefun-when-the-mountain-calls/reward.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop browser ASCII roguelike. One adventurer, shown as `@`, crosses a
seeded mountain pass of nine connected regions, one keyboard turn at a time. Each seed
sets a single quest — recover a relic, break a curse, or drive out a beast. A true clue
(the cairn in Region 2) points the way, the gear found in the pass gates the danger
(crampons for the ice, rope for the cliff gap, lantern for the dark, cloak for the
blizzard), and the pass changes behind you on the way back: an avalanche blocks doors,
a new scar opens, and wraiths rise. Death ends the run, and the run reports its outcome.

## Play

Serve `game/` and open it in desktop Chrome — no build step, no network request:

```sh
node serve.ts
# open http://localhost:8080
```

Move with the arrow keys, WASD, or HJKL. `T` throws a stone, `H` chews herbs,
`F` flares the lantern, `U` sounds the hunting horn, `.` rests, `P` pauses,
`R` starts a new mountain. `?seed=N` fixes the pass; `?shot=start|play|return|end`
stages a screenshot scene instead of running the loop.

## Layout

- `game/` — the game as static files: `index.html` and `src/` (one clear job per
  file: `config`, `random`, `pass`, `world`, `render`, `input`, `shots`, `main`).
- `screenshots/` — four real renders of the game's own code: the title, an ordinary
  encounter with a choice, the changed pass on the way back, and the run's outcome.
- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to `/output` and
  writes `/output/dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — make.fun's game library, unchanged.
- `shots.json` — the four screenshot scenes and their URLs.

ASCII art is drawn in code; no external assets, no libraries. Original work by 2l8.
