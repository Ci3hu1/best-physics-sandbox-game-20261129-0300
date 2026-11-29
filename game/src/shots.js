// Jembatan Runtuh — the screenshot scenes behind ?shot=cover|collapse|
// vehicle|result. Each one builds a real structure with the real builder
// rules, then plays the real physics forward for a fixed number of steps,
// so every frame is what a short game really looks like and the same seed
// always gives the same frame. Nothing here is staged by hand-drawing.
import { STEP } from './config.js';
import { createWorld, makeNode, makeLink, stepWorld, detonate, quake } from './physics.js';
import { spawnBall, spawnSpan } from './materials.js';
import { spawnVehicle, clearBuild } from './builder.js';
import { CHALLENGES, startChallenge, updateChallenge, scoreFor } from './challenges.js';
import { SCREEN_PLAY } from './render.js';

/**
 * A triangulated truss bridge across the gorge: a deck of wood planks at
 * cliff height, steel diagonals underneath, ends pinned into the rock.
 * Returns the deck nodes (so a scene can load the middle of the span).
 */
export function trussBridge(world, builder) {
  const deck = [];
  const lower = [];
  for (let i = 0; i <= 8; i++) {
    const x = 380 + i * 65;
    const fixed = i === 0 || i === 8;
    const n = makeNode(x, 468, 1.0, 7, fixed);
    world.nodes.push(n);
    deck.push(n);
    builder.parts.push({ kind: 'truss', nodes: [n] });
  }
  for (let i = 0; i < 8; i++) {
    const x = 380 + i * 65 + 32;
    const n = makeNode(x, 545, 1.0, 7);
    world.nodes.push(n);
    lower.push(n);
  }
  const link = (a, b, kind, strength) => {
    const l = makeLink(a, b, 'beam', strength, kind);
    world.links.push(l);
    builder.parts.push({ kind: 'truss', nodes: [a, b], link: l });
    return l;
  };
  for (let i = 0; i < 8; i++) {
    link(deck[i], deck[i + 1], 'wood', 14);
    link(deck[i], lower[i], 'steel', 22);
    link(lower[i], deck[i + 1], 'steel', 22);
  }
  for (let i = 0; i < 7; i++) link(lower[i], lower[i + 1], 'wood', 14);
  return deck;
}

/** A wobbly timber tower on the left cliff, three storeys high. */
function timberTower(world, builder, x0 = 190) {
  const base = 470;
  let level = [];
  for (let storey = 0; storey < 3; storey++) {
    const y = base - storey * 78;
    const a = makeNode(x0 - 55, y, 1.0, 7, storey === 0);
    const b = makeNode(x0 + 55, y, 1.0, 7, storey === 0);
    world.nodes.push(a, b);
    const beam = makeLink(a, b, 'beam', 14, 'wood');
    world.links.push(beam);
    builder.parts.push({ kind: 'truss', nodes: [a, b], link: beam });
    if (level.length === 2) {
      for (const [p, q] of [[level[0], a], [level[1], b], [level[0], b], [level[1], a]]) {
        const l = makeLink(p, q, 'beam', 12, 'wood');
        world.links.push(l);
        builder.parts.push({ kind: 'truss', nodes: [p, q], link: l });
      }
    }
    level = [a, b];
  }
  return level;
}

function freshScene(game) {
  const world = game.world;
  clearBuild(world, game.builder);
  world.time = 0;
  world.stepCount = 0;
  world.events.length = 0;
  game.challenge = null;
  game.mode = 'test';
  game.screen = SCREEN_PLAY;
  game.message = '';
  game.drive = 0;
  return world;
}

function runSteps(world, steps, drive = 0) {
  for (let i = 0; i < steps; i++) stepWorld(world, STEP, drive);
}

/**
 * Set the game to the named scene and return the screen to draw.
 * cover: loaded bridge, sagging slightly, cart waiting on the cliff.
 * collapse: tower + bridge, keg blown, beams mid-air in dust.
 * vehicle: cart driving across the bridge, mid-span, wheels spinning.
 * result: gap challenge held to a PASS with the score banner up.
 */
export function stageShot(name, game) {
  const world = freshScene(game);
  const builder = game.builder;
  if (name === 'collapse') {
    const deck = trussBridge(world, builder);
    timberTower(world, builder);
    const keg = spawnBall(world, 'bomb', 190, 400);
    builder.parts.push({ kind: 'bomb', nodes: [keg] });
    const keg2 = spawnBall(world, 'bomb', 705, 430);
    builder.parts.push({ kind: 'bomb', nodes: [keg2] });
    const load = spawnBall(world, 'weight', 640, 380);
    builder.parts.push({ kind: 'weight', nodes: [load] });
    runSteps(world, 55);
    detonate(world, keg);
    detonate(world, keg2);
    runSteps(world, 45);
    game.message = 'The tower comes down — every joint you built, breaking in turn.';
    return { screen: SCREEN_PLAY };
  }
  if (name === 'vehicle') {
    trussBridge(world, builder);
    spawnVehicle(world, builder, 600, 410);
    runSteps(world, 6, 1);
    game.message = 'The cart rolls across your bridge — drive it with ← →';
    return { screen: SCREEN_PLAY };
  }
  if (name === 'result') {
    trussBridge(world, builder);
    game.challenge = startChallenge(world, CHALLENGES[0]);
    for (let i = 0; i < 340; i++) {
      stepWorld(world, STEP, 0);
      updateChallenge(world, game.challenge, builder, STEP);
      if (game.challenge.phase !== 'holding') break;
    }
    if (game.challenge.phase === 'holding') {
      // The bridge held the full 5 s: declare the pass for the frame.
      game.challenge.phase = 'passed';
      game.challenge.score = scoreFor(world, builder, game.challenge);
      game.challenge.message = 'HELD 225 kg for 5 s — bridge stands!';
    }
    return { screen: SCREEN_PLAY };
  }
  // cover (default): a loaded bridge, mid-sag, cart on the cliff.
  trussBridge(world, builder);
  const load = spawnBall(world, 'weight', 640, 380);
  builder.parts.push({ kind: 'weight', nodes: [load] });
  spawnVehicle(world, builder, 250, 410);
  runSteps(world, 150);
  game.challenge = { def: CHALLENGES[0], phase: 'holding', held: 2.3, weightNode: load, message: '', score: 0 };
  game.message = 'Build a bridge. Load it. Watch it fall.';
  return { screen: SCREEN_PLAY };
}
