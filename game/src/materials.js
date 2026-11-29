// Jembatan Runtuh — materials: what each part is made of, what it costs,
// how strong it is, and how it looks. The physics engine only knows nodes
// and links; this file decides which links a part creates and how a part
// draws, so a new material is one entry here, not an engine change.
import { PARTS } from './config.js';
import { makeLink, makeNode } from './physics.js';

export const MATERIAL_DEFS = {
  wood: {
    name: 'Wood plank',
    blurb: 'Light, cheap, snaps under heavy load',
    cost: PARTS.wood.cost,
    strength: 9,
    kind: 'beam',
  },
  steel: {
    name: 'Steel beam',
    blurb: 'Heavy and stiff, holds twice the load',
    cost: PARTS.steel.cost,
    strength: 22,
    kind: 'beam',
  },
  rope: {
    name: 'Rope',
    blurb: 'Pulls only — great for suspension, useless as a strut',
    cost: PARTS.rope.cost,
    strength: 14,
    kind: 'rope',
  },
  wheel: {
    name: 'Wheel',
    blurb: 'Rolls, and drives the vehicle with ← →',
    cost: PARTS.wheel.cost,
    strength: Infinity,
    kind: 'wheel',
  },
  weight: {
    name: 'Test weight',
    blurb: '225 kg of iron — drop it on your bridge',
    cost: PARTS.weight.cost,
    strength: Infinity,
    kind: 'weight',
  },
  bomb: {
    name: 'Powder keg',
    blurb: 'Click it in Test mode to blow it up',
    cost: PARTS.bomb.cost,
    strength: Infinity,
    kind: 'bomb',
  },
};

/**
 * Build a two-node part (plank, beam or rope) between two points and add it
 * to the world. Returns { nodes, link }.
 */
export function spawnSpan(world, kind, x1, y1, x2, y2) {
  const spec = PARTS[kind];
  const def = MATERIAL_DEFS[kind];
  const a = makeNode(x1, y1, spec.mass, spec.radius);
  const b = makeNode(x2, y2, spec.mass, spec.radius);
  world.nodes.push(a, b);
  const link = makeLink(a, b, def.kind, def.strength, kind);
  world.links.push(link);
  return { nodes: [a, b], link };
}

/** Build a single-node part (wheel, weight, bomb) at a point. */
export function spawnBall(world, kind, x, y) {
  const spec = PARTS[kind];
  const node = makeNode(x, y, spec.mass, spec.radius);
  node.kind = kind;
  if (kind === 'wheel') node.wheel = true;
  if (kind === 'bomb') node.bomb = true;
  world.nodes.push(node);
  return node;
}

/**
 * Snap a point to the nearest existing free node within `radius` px, so
 * planks join exactly end-to-end (precise placement, criterion 3). Returns
 * the node or null.
 */
export function snapToNode(world, x, y, radius = 26) {
  let best = null;
  let bestD = radius;
  for (const n of world.nodes) {
    if (n.fixed) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

/** Is the point on solid ground (a cliff top or the valley floor)? */
export function groundHeightAt(x) {
  if (x >= 0 && x < 380) return 470;
  if (x >= 900) return 470;
  return 700;
}
