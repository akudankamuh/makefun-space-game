[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/akudankamuh/makefun-space-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/akudankamuh/makefun-space-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# Starfall Survey — chart the Vesper Reach

Starfall Survey is an original space exploration game built for the make.fun best-space-exploration-game bounty. You fly the survey skiff ISS Meridian across a single hand-made sector, 4200 by 3150, and chart all fourteen of its sites: ember, ocean, verdant, desert, ice, toxic and crystal worlds, two banded gas giants, a ringed garden world, two derelict stations, an asteroid field and the strange Vesper Signal anomaly. Every survey fills the discovery log with a written find, and the sector is seeded, so the same Reach greets you on every visit.

## Play it

Open `game/index.html` in a desktop browser. No build step, no install, no network — the game is static files only.

| Input | What it does |
| --- | --- |
| W A S D or arrow keys | Thrust, turn, and brake the skiff |
| E or Space | Survey the nearest site, when you are in range |
| Mouse hover | Names the site under the cursor |
| Mouse click | Lays in a course to a world or an empty point |
| F | Toggles the autopilot to the course marker |

Fly close to a site and press E (or Space) to scan it. A scan takes a little over a second, costs 2 FUEL, and pays out DATA and SALVAGE; gas giants and ocean worlds also refill FUEL. Thrust burns FUEL too, so plan your hops — running dry in the dark is a long drift home. Clicking a world sets the autopilot flying there and starts the survey on arrival. Chart all 14 sites to finish the Reach.

## Entry layout

- `main.ts` — the Node 22 entrypoint: copies `game/` and `screenshots/` into an output directory and writes `dossier.json`.
- `game/` — the static game: `index.html`, `game.js`, and `style.css`.
- `screenshots/` — three renders of the game (the staged scenes).
- `dossier.json` — the entry dossier produced by `main.ts`.
- `tools/` — the CDP driver and the screenshot helper used during development.
- `test/run-tests.mjs` — the automated play test.

## Verify

```sh
node main.ts
node test/run-tests.mjs
```

`node main.ts` writes the game, the screenshots, and `dossier.json` to the output directory (see `MAKEFUN_OUTPUT_DIR`, else `/output` when it exists, else `./out`). `node test/run-tests.mjs` boots the game in headless Chromium and plays it: thrust, a full survey, and a course click.

## License

MIT — see [LICENSE](LICENSE).
