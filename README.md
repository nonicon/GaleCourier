# Gale Courier — Ember Coast

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/nonicon/GaleCourier/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/nonicon/GaleCourier/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

A complete, original flight game that runs offline in a desktop browser from
its own static files. You fly a courier seaplane over the Ember Coast, an
analytic archipelago rendered by a small software 3D engine on a 2D canvas —
no libraries, no assets, no network requests.

## The contracts

1. **Ring Run** — thread eight sky rings over the home island; clean centres
   score more.
2. **Cargo Drop** — carry the mail crate to the Port Sable beacon and drop it
   under canopy, allowing for wind drift.
3. **Canyon Slalom** — six low gates through the Ember canyon, between the
   walls and the turbines.
4. **Precision Landing** — a crosswind final to the home strip, graded on
   sink rate and centreline.
5. **Free Flight** — the whole coast, a full tank, and the evening light.

Every sortie burns fuel, bends the airframe on a heavy arrival, stalls when
the wing runs out of speed, and can end on the runway, the grass strip, the
beach, or — she is a seaplane, after all — the water.

## Controls

| Input | Action |
| --- | --- |
| Arrow keys | Pitch and roll |
| Hold mouse button + move | Steer with the pointer |
| W / S or Shift / Ctrl, mouse wheel | Throttle |
| Q / E | Rudder |
| C | Chase / cockpit camera |
| F | Flaps |
| G | Landing gear |
| Space | Drop the cargo crate |
| 1–5 | Choose a contract |
| P | Pause |
| R | Restart the sortie |

The HUD carries a compass tape with digital heading, airspeed and altitude
tapes, vertical speed, throttle / fuel / airframe gauges, a live minimap of
the coast, an objective marker with range, and stall, sink-rate and fuel
warnings. The cockpit view adds six lit round instruments, an attitude ball,
annunciator lamps and a turning yoke. Engine, wind and chime audio is
synthesised with WebAudio; the game ships no sound files.

## Play it

Serve the `game/` folder with any static HTTP server and open `index.html`,
or from the repository root:

```sh
node serve.ts   # http://localhost:8080
```

Screenshot presets used for the entry captures (real renders of the game):
`?shot=cover`, `?shot=cockpit`, `?shot=canyon`, `?shot=landing`.

## Structure

- `game/src/world.js` — the analytic Ember Coast: terrain, strips, landmarks
- `game/src/flight.js` — flight model, fuel, damage, missions and scoring
- `game/src/render3d.js` — software 3D renderer: terrain, sea, rings, runway
- `game/src/aircraft.js` — the seaplane in chase view and the lit cockpit
- `game/src/hud.js` — compass, tapes, gauges, minimap, warnings
- `game/src/input.js` — keyboard and mouse with smoothed axes
- `game/src/audio.js` — procedural engine, wind and chimes
- `game/src/shots.js` — screenshot presets
- `game/src/main.js` — boot, loop, menus and mission flow
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`

MIT licensed; see `LICENSE`.
