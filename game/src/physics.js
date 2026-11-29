// Jembatan Runtuh — the physics engine: point-mass Verlet bodies joined by
// breakable distance constraints. No external engine: every rule below is
// ours, and the simulation is deterministic for a fixed seed and step count.
//
// A "part" is one or two nodes. A plank/beam is two nodes held at a fixed
// distance by a beam constraint; a rope is the same pair but only pulls, never
// pushes; a wheel/weight/bomb is a single heavy node with a radius. Pins join
// two parts at a shared node. Collisions are node-vs-static-rectangle and
// node-vs-node (circle) tests. Constraints that take too much load accumulate
// damage, show cracks, then snap.
import { STEP, GRAVITY, DAMPING, SOLVER_ITERATIONS, CLIFF_LEFT, CLIFF_RIGHT, VALLEY_FLOOR } from './config.js';

export const STATICS = [CLIFF_LEFT, CLIFF_RIGHT, VALLEY_FLOOR];

let nextNodeId = 1;
let nextLinkId = 1;

/** A point mass. `fixed` nodes are pinned to the world (cliff anchors). */
export function makeNode(x, y, mass, radius, fixed = false) {
  return {
    id: nextNodeId++,
    x, y, px: x, py: y,
    mass, invMass: fixed ? 0 : 1 / mass,
    radius, fixed,
    // Velocity the last step produced, kept for impact detection.
    vx: 0, vy: 0,
    // Largest impact speed this step; render turns it into dust.
    impact: 0,
  };
}

/**
 * A distance constraint between two nodes.
 * type 'beam': pushes and pulls (a plank, a steel beam, a pin).
 * type 'rope': pulls only, goes slack when the nodes are closer than rest.
 * `strength` is the load (px of correction per solver pass) the link can
 * take before it starts cracking; `damage` 0..1, breaks at 1.
 */
export function makeLink(a, b, type, strength, material) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    id: nextLinkId++,
    a, b, type,
    rest: Math.hypot(dx, dy),
    strength, material,
    damage: 0,
    strain: 0,
    broken: false,
  };
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 0.0001;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/** A fresh, empty world: nodes, links, particles, clock and event log. */
export function createWorld(seed = 1) {
  return {
    nodes: [],
    links: [],
    particles: [],
    statics: STATICS,
    time: 0,
    stepCount: 0,
    brokenCount: 0,
    maxLoad: 0,
    rngState: seed >>> 0,
    events: [],
  };
}

/** Deterministic PRNG (mulberry32) so seeded scenes replay exactly. */
export function rng(world) {
  world.rngState = (world.rngState + 0x6D2B79F5) >>> 0;
  let t = world.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function addNode(world, node) {
  world.nodes.push(node);
  return node;
}

export function addLink(world, link) {
  world.links.push(link);
  return link;
}

/** Remove every node and link (keep the clock running for the HUD). */
export function clearDynamic(world) {
  world.nodes.length = 0;
  world.links.length = 0;
  world.particles.length = 0;
  world.brokenCount = 0;
  world.maxLoad = 0;
  world.events.length = 0;
}

function collideStatics(world) {
  for (const n of world.nodes) {
    if (n.fixed || n.invMass === 0) continue;
    for (const s of world.statics) {
      const cx = Math.max(s.x, Math.min(n.x, s.x + s.w));
      const cy = Math.max(s.y, Math.min(n.y, s.y + s.h));
      const dx = n.x - cx;
      const dy = n.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= n.radius * n.radius) continue;
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (n.radius - d) / d;
        n.x += dx * push;
        n.y += dy * push;
      } else {
        // Centre inside the rectangle: push out along the shallowest side.
        const left = n.x - s.x;
        const right = s.x + s.w - n.x;
        const top = n.y - s.y;
        const bottom = s.y + s.h - n.y;
        const m = Math.min(left, right, top, bottom);
        if (m === top) n.y = s.y - n.radius;
        else if (m === bottom) n.y = s.y + s.h + n.radius;
        else if (m === left) n.x = s.x - n.radius;
        else n.x = s.x + s.w + n.radius;
      }
    }
    // Keep nodes inside the field horizontally.
    if (n.x < n.radius) n.x = n.radius;
    if (n.x > 1280 - n.radius) n.x = 1280 - n.radius;
    if (n.y > 720 - n.radius) n.y = 720 - n.radius;
  }
}

function collideNodes(world) {
  const nodes = world.nodes;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      const min = a.radius + b.radius;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 < 0.0001) continue;
      const d = Math.sqrt(d2);
      const overlap = (min - d) / d;
      const wa = a.invMass / (a.invMass + b.invMass || 1);
      const wb = b.invMass / (a.invMass + b.invMass || 1);
      a.x -= dx * overlap * wa;
      a.y -= dy * overlap * wa;
      b.x += dx * overlap * wb;
      b.y += dy * overlap * wb;
    }
  }
}

/**
 * Node-vs-beam collision: a beam is a capsule (its segment plus half its
 * width), so a weight or wheel can rest ON a deck instead of slipping
 * between its joints. A node's own links are skipped (it is already on them).
 */
function collideLinks(world) {
  for (const n of world.nodes) {
    if (n.fixed || n.invMass === 0) continue;
    for (const l of world.links) {
      if (l.broken || l.a === n || l.b === n) continue;
      const halfW = l.material === 'steel' ? 5 : 7.5;
      const min = n.radius + halfW;
      const dx = l.b.x - l.a.x;
      const dy = l.b.y - l.a.y;
      const len2 = dx * dx + dy * dy || 0.0001;
      let t = ((n.x - l.a.x) * dx + (n.y - l.a.y) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = l.a.x + t * dx;
      const cy = l.a.y + t * dy;
      const ox = n.x - cx;
      const oy = n.y - cy;
      const d2 = ox * ox + oy * oy;
      if (d2 >= min * min || d2 < 0.0001) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / d;
      n.x += ox * push;
      n.y += oy * push;
    }
  }
}

function solveLinks(world) {
  for (const link of world.links) {
    if (link.broken) continue;
    const { a, b } = link;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const diff = dist - link.rest;
    // Ropes go slack instead of pushing apart.
    if (link.type === 'rope' && diff < 0) {
      link.strain = 0;
      continue;
    }
    const strain = Math.abs(diff) / link.rest;
    link.strain = strain;
    // Load on this link: how hard the solver had to pull, scaled by strain.
    const load = Math.abs(diff) * (1 + strain * 8);
    if (load > world.maxLoad) world.maxLoad = load;
    if (load > link.strength) {
      link.damage += (load - link.strength) / link.strength * 0.25;
      if (link.damage >= 1) {
        link.broken = true;
        world.brokenCount += 1;
        world.events.push({ type: 'break', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, material: link.material });
        burst(world, (a.x + b.x) / 2, (a.y + b.y) / 2, link.material === 'wood' ? 10 : 6, link.material);
        spawnDebris(world, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(b.y - a.y, b.x - a.x), link.rest, link.material);
        continue;
      }
    } else if (link.damage > 0) {
      // Unloaded links slowly recover their cracks (a bridge that survives
      // a wobble is not permanently half-broken).
      link.damage = Math.max(0, link.damage - 0.002);
    }
    const wSum = a.invMass + b.invMass;
    if (wSum === 0) continue;
    const nx = dx / dist;
    const ny = dy / dist;
    const corr = diff / wSum;
    a.x += nx * corr * a.invMass;
    a.y += ny * corr * a.invMass;
    b.x -= nx * corr * b.invMass;
    b.y -= ny * corr * b.invMass;
  }
}

/** Spawn a falling plank of debris where a link snapped (drawn, not simulated). */
export function spawnDebris(world, x, y, angle, len, material) {
  if (world.particles.length >= 400) return;
  world.particles.push({
    x, y,
    vx: (rng(world) - 0.5) * 160,
    vy: -40 - rng(world) * 120,
    life: 1.4,
    age: 0,
    size: 6,
    kind: 'debris',
    angle,
    spin: (rng(world) - 0.5) * 6,
    len,
    material,
  });
}

/** Spawn `count` dust/debris particles at (x, y). Pooled: capped at 400. */
export function burst(world, x, y, count, kind) {
  for (let i = 0; i < count; i++) {
    if (world.particles.length >= 400) return;
    const angle = rng(world) * Math.PI * 2;
    const speed = 40 + rng(world) * 220;
    world.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      life: 0.5 + rng(world) * 0.7,
      age: 0,
      size: 2 + rng(world) * 4,
      kind,
    });
  }
}

function stepParticles(world, dt) {
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.age += dt;
    if (p.age >= p.life) {
      world.particles.splice(i, 1);
      continue;
    }
    p.vy += GRAVITY * 0.55 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.985;
    if (p.kind === 'debris') p.angle += p.spin * dt;
    if (p.y > 716) { p.y = 716; p.vy *= -0.3; p.vx *= 0.7; }
  }
}

/**
 * One fixed step of the world. `drive` (-1, 0, 1) is the vehicle throttle:
 * wheels touching a surface get a horizontal push, so a built vehicle can
 * actually drive across its own bridge.
 */
export function stepWorld(world, dt = STEP, drive = 0) {
  const prevY = new Map();
  for (const n of world.nodes) {
    if (n.fixed || n.invMass === 0) continue;
    const vx = (n.x - n.px) * DAMPING;
    const vy = (n.y - n.py) * DAMPING;
    n.px = n.x;
    n.py = n.y;
    n.x += vx;
    n.y += vy + GRAVITY * dt * dt;
    n.vx = vx / dt;
    n.vy = vy / dt;
    prevY.set(n.id, n.py);
  }

  // Vehicle drive: a wheel in contact with a surface rolls. Contact means
  // a static rectangle (cliff, valley floor) or a bridge link under it.
  if (drive !== 0) {
    for (const n of world.nodes) {
      if (!n.wheel || n.invMass === 0) continue;
      let touching = false;
      for (const s of world.statics) {
        const cx = Math.max(s.x, Math.min(n.x, s.x + s.w));
        const cy = Math.max(s.y, Math.min(n.y, s.y + s.h));
        const dx = n.x - cx;
        const dy = n.y - cy;
        if (dx * dx + dy * dy <= (n.radius + 2) * (n.radius + 2)) touching = true;
      }
      if (!touching) {
        for (const l of world.links) {
          if (l.broken || l.a === n || l.b === n) continue;
          const d = distToSegment(n.x, n.y, l.a.x, l.a.y, l.b.x, l.b.y);
          if (d <= n.radius + 4) { touching = true; break; }
        }
      }
      if (touching) {
        n.x += drive * 2.2;
        n.spin = (n.spin ?? 0) + drive * 0.12;
      }
    }
  }

  for (let i = 0; i < SOLVER_ITERATIONS; i++) {
    solveLinks(world);
    collideStatics(world);
    collideNodes(world);
    collideLinks(world);
  }

  // Impact dust: a node that suddenly slowed down hit something hard.
  for (const n of world.nodes) {
    const oldVy = prevY.has(n.id) ? (n.y - prevY.get(n.id)) / dt : 0;
    const impact = Math.abs(n.vy - oldVy);
    n.impact = impact;
    if (impact > 260 && n.y > 100) {
      burst(world, n.x, n.y + n.radius * 0.5, 3, 'dust');
    }
  }

  stepParticles(world, dt);
  world.time += dt;
  world.stepCount += 1;
}

/** A quake: shake every free node sideways, harder near the ground. */
export function quake(world, power = 1) {
  for (const n of world.nodes) {
    if (n.fixed || n.invMass === 0) continue;
    const depth = Math.max(0, (n.y - 300) / 400);
    n.x += (rng(world) - 0.5) * 26 * power * (0.4 + depth);
    n.px -= (rng(world) - 0.5) * 10 * power;
  }
  world.events.push({ type: 'quake', x: 640, y: 360, material: 'dust' });
}

/**
 * Detonate a bomb node: a radial impulse to every node in range, the bomb
 * itself removed, and a burst of smoke and sparks. Returns nodes hit.
 */
export function detonate(world, bombNode) {
  const R = 260;
  let hit = 0;
  for (const n of world.nodes) {
    if (n === bombNode || n.fixed) continue;
    const dx = n.x - bombNode.x;
    const dy = n.y - bombNode.y;
    const d = Math.hypot(dx, dy);
    if (d > R || d < 0.001) continue;
    const force = (1 - d / R) * 620;
    n.px -= (dx / d) * force * STEP;
    n.py -= (dy / d) * force * STEP;
    hit += 1;
  }
  // Blast overpressure: links near the blast take direct damage — the
  // shock snaps close joints outright and cracks the ones further out,
  // which the solver then finishes off under load.
  for (const l of world.links) {
    if (l.broken) continue;
    const mx = (l.a.x + l.b.x) / 2 - bombNode.x;
    const my = (l.a.y + l.b.y) / 2 - bombNode.y;
    const d = Math.hypot(mx, my);
    if (d > R) continue;
    l.damage += (1 - d / R) * 1.6;
    if (l.damage >= 1) {
      l.broken = true;
      world.brokenCount += 1;
      world.events.push({ type: 'break', x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2, material: l.material });
      burst(world, (l.a.x + l.b.x) / 2, (l.a.y + l.b.y) / 2, 6, l.material);
      spawnDebris(world, (l.a.x + l.b.x) / 2, (l.a.y + l.b.y) / 2, Math.atan2(l.b.y - l.a.y, l.b.x - l.a.x), l.rest, l.material);
    }
  }
  burst(world, bombNode.x, bombNode.y, 26, 'smoke');
  burst(world, bombNode.x, bombNode.y, 14, 'spark');
  world.nodes = world.nodes.filter((n) => n !== bombNode);
  world.events.push({ type: 'explosion', x: bombNode.x, y: bombNode.y, material: 'spark' });
  return hit;
}

/** The highest load any link has carried, as a 0..1 "stress meter". */
export function stressLevel(world) {
  return Math.min(1, world.maxLoad / 26);
}
