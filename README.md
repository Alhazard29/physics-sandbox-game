# physics-sandbox-game

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Alhazard29/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Alhazard29/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Toppleworks — a physics sandbox game with its own vanilla-JS physics engine (gravity, stacking, collisions, friction, restitution, sleeping bodies). Spawn balls, crates, planks and wheels, drag them around, blow things up with bombs, gust wind, and change gravity. Two challenges beyond free play: Topple the Tower (fire the cannon — 5 balls — knock 9 of 12 wall blocks down) and Bridge the Gap (stack crates as a pier, lay one 280px plank across the 240px gap, roll the cart across; budget 8 planks + 6 crates). Synthesised WebAudio sounds, no files, no network.

## Run it

```sh
node --version # 22.18+
python3 -m http.server 8080 --directory game
# open http://localhost:8080 in desktop Chrome
```

Or serve `game/` with any static server and open `index.html`. Play with mouse + keyboard: keys 1–8 pick a tool, G cycles gravity, F fires the cannon / rolls the cart, H shows help, Esc pauses, R restarts the mode.

---

<sub>Entered on [make.fun](https://make.fun/?ref=4zhb3zrh&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
