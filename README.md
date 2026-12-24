# Lantern Vale

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/mooreeip471/lantern-vale-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/mooreeip471/lantern-vale-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An open world game for the make.fun bounty
[Make the best open world game](https://make.fun/c/best-open-world-game-20261224-0000).

You are the lantern-keeper of a golden valley at the edge of dusk. The great
beacon on Sunspire has gone dark, its flame scattered into five lantern shards,
and shadow wisps haunt the Ember Ruins. Cross the vale however you like —
on foot over the Tealwater bridge, galloping on Clover the horse, or sailing
Bram's boat across Mirror Lake — gather the shards, drive off the wisps, and
relight the beacon.

## The world

- **Coralroof Village** — coral roofs, market stalls, a well, a windmill, and
  five villagers to talk to (Elder Mira, Bram the ferryman, Pip, Sana the
  stablehand, and Old Fen in the pinewood).
- **Mirror Lake & the Tealwater River** — sail to Shard Isle, or cross by bridge.
- **Whisper Pinewood, Firefly Meadow, the Ember Ruins, Sunspire Mountain** —
  deer graze, a market cart trundles to the dock, and lantern posts light the
  routes home after dark.
- A five-stage quest with a gold route marker and minimap, a full map (**M**),
  health and stamina, sun coins and glowberries, shadow-wisp combat, a full
  day–night cycle, and rain and fog that roll through the vale.

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrows | Move |
| Mouse drag | Look around |
| Shift | Sprint / gallop |
| E | Talk · ride Clover · sail the boat · step ashore · light the beacon |
| Click or F | Lantern swing |
| M | Full map |
| H | Help |
| P | Pause |

## Run it

Static files, no build step, no network requests — everything is drawn and
synthesised in code (canvas + WebAudio).

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve the `game/` folder with any static HTTP server and open `index.html`.
`main.ts` writes the make.fun dossier: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## Screenshots

Real renders of the game (`?shot=cover|village|night|ruins&seed=7` stages each
scene through the game's own rules): golden hour over the vale, a village
conversation, sailing Mirror Lake by lantern light, and the shadow wisps
at the Ember Ruins.

---

<sub>Entered on [make.fun](https://make.fun/?ref=44gqxf0t&utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
