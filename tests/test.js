// Jembatan Runtuh — tests (node --test). Physics unit tests plus a seeded
// simulation test: the same truss bridge, run twice from the same seed,
// must end in exactly the same place, and must hold the 225 kg load.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, makeNode, makeLink, stepWorld, detonate, quake, rng, addNode, addLink } from '../game/src/physics.js';
import { trussBridge } from '../game/src/shots.js';
import { createBuilder, spawnVehicle } from '../game/src/builder.js';
import { CHALLENGES, startChallenge, updateChallenge } from '../game/src/challenges.js';
import { STEP } from '../game/src/config.js';

test('gravity pulls a free node down', () => {
  const w = createWorld(7);
  const n = makeNode(640, 100, 1, 5);
  addNode(w, n);
  stepWorld(w);
  assert.ok(n.y > 100, `node should fall, y=${n.y}`);
  assert.ok(n.y < 101, `one step moves it less than a pixel, y=${n.y}`);
});

test('a beam holds its two nodes at rest length', () => {
  const w = createWorld(7);
  const a = makeNode(100, 100, 1, 5);
  const b = makeNode(200, 100, 1, 5);
  addNode(w, a);
  addNode(w, b);
  addLink(w, makeLink(a, b, 'beam', 100, 'wood'));
  for (let i = 0; i < 120; i++) stepWorld(w);
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  assert.ok(Math.abs(d - 100) < 1.5, `beam length drifted to ${d}`);
});

test('a rope pulls but never pushes', () => {
  const w = createWorld(7);
  const a = makeNode(100, 100, 1, 5);
  const b = makeNode(130, 100, 1, 5); // closer than rest: slack
  addNode(w, a);
  addNode(w, b);
  const link = makeLink(a, b, 'rope', 100, 'rope');
  link.rest = 100;
  addLink(w, link);
  stepWorld(w);
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  assert.ok(d < 100, `slack rope must not push nodes apart, d=${d}`);
});

test('an overloaded beam cracks and snaps', () => {
  const w = createWorld(7);
  const a = makeNode(100, 100, 1, 5, true); // fixed anchor
  const b = makeNode(200, 100, 50, 5); // very heavy free end
  addNode(w, a);
  addNode(w, b);
  const link = makeLink(a, b, 'beam', 0.5, 'wood');
  addLink(w, link);
  for (let i = 0; i < 600 && !link.broken; i++) stepWorld(w);
  assert.ok(link.broken, 'the weak beam should have snapped under the load');
  assert.ok(w.brokenCount >= 1);
});

test('a node resting on a cliff does not sink through it', () => {
  const w = createWorld(7);
  const n = makeNode(200, 460, 1, 10);
  addNode(w, n);
  for (let i = 0; i < 180; i++) stepWorld(w);
  assert.ok(n.y <= 470 - 10 + 1.5, `node sank into the cliff, y=${n.y}`);
  assert.ok(n.y > 400, `node fell through the world, y=${n.y}`);
});

test('quake shakes free nodes sideways', () => {
  const w = createWorld(7);
  const n = makeNode(640, 400, 1, 5);
  addNode(w, n);
  const x0 = n.x;
  quake(w, 1);
  assert.notEqual(n.x, x0, 'quake must move the node');
});

test('a bomb blast pushes nearby nodes away', () => {
  const w = createWorld(7);
  const bomb = makeNode(640, 300, 1, 18);
  bomb.bomb = true;
  const near = makeNode(680, 300, 1, 5);
  addNode(w, bomb);
  addNode(w, near);
  const hit = detonate(w, bomb);
  assert.equal(hit, 1);
  assert.ok(!w.nodes.includes(bomb), 'the bomb node is consumed');
  stepWorld(w);
  assert.ok(near.x > 680, `blast should push the node right, x=${near.x}`);
});

test('seeded RNG replays the same sequence', () => {
  const a = createWorld(42);
  const b = createWorld(42);
  const seqA = [rng(a), rng(a), rng(a)];
  const seqB = [rng(b), rng(b), rng(b)];
  assert.deepEqual(seqA, seqB);
});

test('seeded bridge sim is deterministic and holds the load', () => {
  const run = () => {
    const world = createWorld(20261129);
    const builder = createBuilder();
    trussBridge(world, builder);
    const challenge = startChallenge(world, CHALLENGES[0]);
    let outcome = null;
    for (let i = 0; i < 360; i++) {
      stepWorld(world, STEP, 0);
      outcome = updateChallenge(world, challenge, builder, STEP);
      if (outcome) break;
    }
    const weight = challenge.weightNode;
    return { outcome, broken: world.brokenCount, wx: weight.x, wy: weight.y, steps: world.stepCount };
  };
  const first = run();
  const second = run();
  assert.deepEqual(first, second, 'same seed must give the same result');
  assert.equal(first.outcome, 'passed', `bridge should hold the load, got ${first.outcome} (broken=${first.broken}, weight y=${first.wy})`);
});

test('the cart sits still on the cliff and does not explode apart', () => {
  const world = createWorld(20261129);
  const builder = createBuilder();
  const v = spawnVehicle(world, builder, 250, 410);
  assert.ok(v, 'cart should fit the budget');
  const x0 = v.nodes.map((n) => n.x);
  for (let i = 0; i < 180; i++) stepWorld(world, STEP, 0);
  assert.equal(world.brokenCount, 0, 'no link should snap while the cart idles');
  for (let i = 0; i < v.nodes.length; i++) {
    assert.ok(Math.abs(v.nodes[i].x - x0[i]) < 30, `cart node ${i} drifted from ${x0[i]} to ${v.nodes[i].x}`);
    assert.ok(v.nodes[i].y < 500, `cart node ${i} fell off the cliff, y=${v.nodes[i].y}`);
  }
});

test('the same bridge with a bomb under it collapses', () => {
  const world = createWorld(20261129);
  const builder = createBuilder();
  trussBridge(world, builder);
  const keg = makeNode(640, 500, 1, 18);
  keg.bomb = true;
  addNode(world, keg);
  for (let i = 0; i < 60; i++) stepWorld(world, STEP, 0);
  detonate(world, keg);
  const brokenBefore = world.brokenCount;
  for (let i = 0; i < 240; i++) stepWorld(world, STEP, 0);
  assert.ok(world.brokenCount > brokenBefore || world.nodes.some((n) => n.y > 600),
    'the blast should break links or drop parts into the gorge');
});
