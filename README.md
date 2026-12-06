# Starlight Atlas

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Lxq516008/make-lxq-best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Lxq516008/make-lxq-best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Fly the survey ship **Kestrel** through the unmapped sector "The Pale Reach": scan planets and anomalies to learn what they hold, hold still beside them to survey, and mind your fuel — every burn is a decision, and the star throws a flare every 75 seconds. Dock at Haven Ring or Farlight Depot to sell ore, refuel and repair. Chart all 11 sites to complete the mission.

- 8 hand-drawn planets (terran, desert, ice, ringed gas giant, volcanic, ocean, barren, jungle), 3 anomalies (a derelict colony ship, a repeating signal, a blooming nebula), 2 stations and 2 asteroid belts in one seeded sector
- Inertia flight with boost, braking and click-to-fly autopilot; scooping ore from slow drift through the belts
- A discovery log of everything found, a live sector map, and a mission clock in sols
- Synthesized WebAudio sound: thrust hum, scan pings, discovery chimes, flare alarm — no audio files

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

WASD / arrows thrust · SHIFT boost · SPACE brake · E scan · CLICK set course · P pause · M sound · R restart.

## Shots

The four screenshots in `screenshots/` are real renders of the game's own code, staged by `game/src/shots.js` (`?shot=start|play|discovery|end&seed=1`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=a0pz932n&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
