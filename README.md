# Jembatan Runtuh — build bridges, load them, watch them fall

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Ci3hu1/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Ci3hu1/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A physics sandbox game built for make.fun's **"Make the best physics sandbox game"** bounty ($100 in USDC).

You build structures from wood planks, steel beams, ropes, wheels, weights and powder kegs across a 520 m gorge — then test them: drop a 225 kg load on your bridge, drive a cart across it, shake it with a quake, or blow it up. Structures sag, crack, and snap joint by joint, with dust, debris and synthesised Web Audio sound. Three challenges give free play a goal: span the gap, stack a tower, survive the quake.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/` is plain static files (vanilla JS + HTML5 Canvas, custom Verlet rigid-body engine written for this game). Node 22+ and a desktop browser are all it needs.

## How to play

- **1–6** pick a tool: wood plank, steel beam, rope, wheel, test weight, powder keg
- **Drag** to place planks, beams and ropes (they snap to existing joints)
- **Click** to drop wheels, weights and kegs; **right-click** erases
- **SPACE** toggles TEST — gravity takes over; **← →** drive the cart
- **Q** quake, **R** clear, **M** mute, **1–3** pick a challenge

## Layout

- `game/src/physics.js` — the engine (Verlet nodes, breakable links, collisions)
- `game/src/materials.js` — what each part is made of
- `game/src/builder.js` — toolbar, placement, the driveable cart
- `game/src/challenges.js` — the three challenges and scoring
- `game/src/render.js` — sky, cliffs, textured materials, cracks, HUD
- `game/src/audio.js` — synthesised Web Audio effects (no audio files)
- `game/src/shots.js` — seeded screenshot scenes
- `game/src/main.js` — game state and the fixed-timestep loop
- `game/src/input.js` — mouse / touch / keyboard
- `game/src/config.js` — every tuning number in one place

## Tests

```sh
node --test tests/
```

## License

MIT — see [LICENSE](LICENSE).
