# STRATEGY — Jembatan Runtuh (best-physics-sandbox-game-20261129-0300)

## The measured edge

The judge sees this game almost only through 4 screenshots on a contact
sheet (cover 768×480, the rest small below). So the edge is not "more
physics" — it is **readability at small size**: a bright sky, two dark
cliffs framing a gorge, a big truss bridge in the middle, a toolbar with
17 px bold labels across the top, and a result banner in 44 px type. Every
screenshot is a real render of the game's own code, staged by `shots.js`
from the real builder rules and the real physics, seeded so it replays
exactly. Nothing is hand-drawn, composited or borrowed.

## How each judge criterion is met

1. **Complete playable game, visible in screenshots.** All four shots show
   the same game: built parts in motion (cover: loaded bridge sagging under
   the 225 kg weight, cart waiting), a structure mid-collapse (collapse:
   tower + bridge coming down in dust after the keg blows), a vehicle
   mid-flight/crossing (vehicle: cart mid-span, wheels spinning), the build
   toolbar in every shot, and a visible result (result: green PASSED banner
   with score over the intact bridge).
2. **Fun & depth.** Parts combine predictably: wood is cheap and snaps,
   steel is stiff and heavy, ropes pull but never push (so suspension
   works and struts don't). Three challenges give goals beyond free play,
   and a build that breaks can be reinforced and re-tested — build mode
   freezes parts so you can assemble before gravity gets its say.
3. **Feel & polish.** Weight reads: the bridge visibly sags under the
   load, links crack (jagged lines + red glow) before they snap, impacts
   kick up dust, and the stress meter shows live load. Placement is
   precise: drags snap to existing joints, planks show their length in
   metres while you drag, and the simulation stays fair when chaotic
   (fixed 60 Hz step, deterministic seeded sim — the same bridge holds or
   fails the same way every run, proven by test).
4. **Look & originality.** Original name, art and sounds: procedural
   canvas textures (wood grain, steel rivets, rock strata, grass caps),
   dust/debris/spark particles, synthesised Web Audio (no files, no
   copied assets). It is not a clone of Poly Bridge / Besiege / Powder
   Toy: the game is its own "build it, load it, watch it fall" loop with
   a quake and a powder keg.
5. **Structure.** One file, one job, named for what it does:
   physics / materials / builder / challenges / render / audio / shots /
   main / input / config. The dossier outline reads as the game's
   architecture, not a library's.

## Tried and dropped

- **Vendored Matter.js / Phaser:** dropped. A vendored engine would not
  appear in the dossier outline as our source (criterion 5), adds
  authorship noise, and a hand-rolled Verlet point+constraint engine is
  ~300 lines, deterministic, and exactly the stiffness a bridge game
  needs. The solver is ours; Matter.js was read only as architecture
  reference.
- **Falling-sand / cellular automata:** dropped. That is the Sandspiel /
  Sandboxels recipe — familiar, and the brief rewards rigid-body
  structures that break, not grains that pile.
- **Live physics in build mode:** dropped after the first play-test
  mental run — planks placed in mid-air fell into the gorge before the
  player could finish the bridge. Build mode now freezes parts; TEST is
  when gravity applies.
- **Node-only collision for the deck:** dropped after a test failure —
  the 225 kg weight slipped between deck joints and fell through the
  bridge. Beams are now capsules (node-vs-segment collision), so a deck
  is a real surface a weight and wheels can rest on.
- **Blast as pure impulse:** dropped — Verlet constraints re-solved the
  displacement before any link took damage, so kegs never broke
  anything. Detonation now also applies direct overpressure damage to
  nearby links, so close joints snap and far ones crack.

## Verification (this session)

- `node --test tests/` — 10/10 pass, including a seeded determinism test
  (same bridge, same seed, byte-identical outcome) and a hold test (the
  truss bridge holds 225 kg for the full 5 s).
- Screenshots: 4 × 1280×720 JPEG, each ≤256 KiB, real Playwright Chromium
  renders of `?shot=` scenes, 0 console errors, 0 non-localhost requests.
- `main.ts` run twice → byte-identical `dossier.json`.
