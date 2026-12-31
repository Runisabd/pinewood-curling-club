# Pinewood Curling Club

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Runisabd/pinewood-curling-club/rank.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Runisabd/pinewood-curling-club/reward.svg)](https://make.fun/c/best-curling-game-20261228-2125)

The roaring game, from above: a complete curling match in the browser,
played on a lantern-lit lodge sheet. Four ends, eight stones a side, the
hammer throwing last — draws, guards, freezes and takeouts against a rival
skip who simulates every candidate shot on the real physics before choosing
one, then throws it with a human amount of error.

## Play

Serve `game/` with any static server, or:

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network requests: every script is a file under `game/`,
every sound is synthesised with WebAudio, every picture is canvas shapes.

## Controls

- **Mouse** — aim the skip's broom on the tee line (the dotted line bends
  with the chosen turn and shows where the stone rests)
- **↑ / ↓ or mouse wheel** — weight, from guard through draw to peel
- **Q / E** — turn: which way the stone curls as it slows
- **1 / 2 / 3** — call the shot: draw, guard, takeout (sets weight and line)
- **Space / Enter / THROW button** — deliver the stone
- **Hold mouse (or Space) in front of your moving stone** — sweep: the
  brush trail melts the pebble, straightening the line and carrying the
  stone farther. The rival's sweepers judge their own weight.
- **H** — help card · **M** — mute · **R** — restart the match

## Rules as played

Nearest the button scores, one point per stone nearer than the other side's
best. The scoring team gives up the hammer; a blank end keeps it. A stone
stopping short of the hog line untouched is removed, through the back line
is out, and the side boards rattle stones back into play. A tied match goes
to an extra end. Three rival difficulties: Rookie, Club, Pro skip.

## Layout

- `game/index.html` — the page; loads `game/src/main.js`
- `game/src/physics.js` — sheet geometry, sliding, curl, collisions, scoring
- `game/src/ai.js` — the rival skip's shot planning
- `game/src/render.js` — the lodge, sheet, house, stones, brush, scoreboard
- `game/src/audio.js` — synthesised ice rumble, clacks, swishes, chimes
- `game/src/main.js` — match flow, turns, input, staged screenshot scenes
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with `vendor/makefun-game.ts`
- `screenshots/` — four renders of the game itself (first is the cover)

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
