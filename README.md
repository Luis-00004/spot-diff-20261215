# Same Shape, Wrong Job

[![make.fun · best-spot-the-difference-game-20261215-0400](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/Luis-00004/spot-diff-20261215/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400/leaderboard)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/Luis-00004/spot-diff-20261215/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400/leaderboard)

A spot-the-difference game where **nothing changed colour — everything changed
jobs**. In the right-hand panel the umbrella has flipped over and gone sailing,
the brass key stirs soup, and the wall clock tells the season instead of the
time. Every difference is semantic: same shape, same shelf, wrong job. Decoys
are pixel-identical, so the only way to win is to ask what each object is
*for* — and notice when the answer is silly.

## How to play

- Two panels, twelve objects each. Click an object in **either** panel when
  its right-hand twin is doing the wrong job.
- **5 levels** — Kitchen, Study, Garden Shed, Clock Room, Inventor's Attic —
  with 5, 6, 7, 8 and 9 wrong jobs to find against a countdown timer.
- Wrong click: **−5 seconds and −50 points**, combo reset, screen shake.
  Correct clicks build a combo worth +25 each; finishing banks a time bonus.
- Limited hints (`H`) pulse one hiding place for −30 points.
- Numbered green rings mark finds on both panels; a big red counter always
  shows how many are **left to find**, and every find explains the joke
  ("Umbrella → umbrella-boat — it flipped over and went sailing").
- Keyboard fully supported: arrow keys move a crosshair (it hops between
  panels), `Enter` clicks, `Tab` switches panel, `P` pause, `R` retry,
  `M` mute. Sound is synthesized with WebAudio — no audio files.

## Tech

Plain canvas + ES modules, zero dependencies, zero network requests, fully
offline. All 32 objects are drawn procedurally in code, each with a "real job"
and a "wrong job" painting (`game/src/main.js`); level layouts, differences
and explanations are data (`game/src/levels.js`). Decor is seeded per level so
both panels match exactly.

```sh
node serve.ts        # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

Screenshot states are real game renders via `?demo=cover|start|play3|win`
(see `shots.json`). MIT licensed.
