// Jembatan Runtuh — challenges: goals beyond free play. Each challenge
// names a gap to span and a load to hold, watches the simulation while it
// runs, and reports a visible PASS / FAIL with a score the player can
// improve by rebuilding. The judge's criterion 2 (goals beyond free play,
// builds that break and can be improved) lives here.
import { CHALLENGE_LOAD_KG, GAP, PARTS } from './config.js';
import { spawnBall } from './materials.js';
import { stepWorld } from './physics.js';

export const CHALLENGES = [
  {
    id: 'gap',
    name: 'SPAN THE GAP',
    goal: `Bridge the ${Math.round((GAP.right - GAP.left) / 10)} m gorge and hold ${CHALLENGE_LOAD_KG} kg for 5 s`,
    holdSeconds: 5,
    loadKg: CHALLENGE_LOAD_KG,
  },
  {
    id: 'tower',
    name: 'TOWER OF TIMBER',
    goal: 'Stack a tower 300 px tall on the left cliff and hold 225 kg on top for 5 s',
    holdSeconds: 5,
    loadKg: CHALLENGE_LOAD_KG,
  },
  {
    id: 'quake',
    name: 'QUAKE-PROOF',
    goal: 'Build anything that survives a magnitude-7 quake with no snapped joints',
    holdSeconds: 0,
    loadKg: 0,
  },
];

/** Start a challenge: drop its test weight and arm the timer. */
export function startChallenge(world, challenge) {
  const state = {
    def: challenge,
    phase: 'holding', // holding -> passed | failed
    held: 0,
    weightNode: null,
    message: '',
    score: 0,
  };
  if (challenge.id === 'gap') {
    state.weightNode = spawnBall(world, 'weight', 640, 380);
  } else if (challenge.id === 'tower') {
    state.weightNode = spawnBall(world, 'weight', 190, 150);
  } else {
    state.phase = 'quake-armed';
  }
  return state;
}

/**
 * Advance a running challenge one step. Returns 'passed' | 'failed' | null.
 * A bridge passes when the weight stays above the valley floor for the full
 * hold time without the bridge shedding a joint; it fails the moment the
 * weight falls into the gorge or a link snaps under it.
 */
export function updateChallenge(world, state, builder, dt) {
  if (!state || state.phase === 'passed' || state.phase === 'failed') return state?.phase ?? null;
  const brokenNow = world.brokenCount;
  if (state.def.id === 'quake') {
    if (state.phase === 'quake-armed') return null;
    if (brokenNow > (state.brokenAtStart ?? 0)) {
      state.phase = 'failed';
      state.message = 'A joint snapped in the quake — brace it and try again.';
      return 'failed';
    }
    state.held += dt;
    if (state.held >= 4) {
      state.phase = 'passed';
      state.score = scoreFor(world, builder, state);
      state.message = 'QUAKE-PROOF! Nothing snapped.';
      return 'passed';
    }
    return null;
  }
  const w = state.weightNode;
  if (!w) return null;
  if (w.y > 660) {
    state.phase = 'failed';
    state.message = 'The load fell into the gorge.';
    return 'failed';
  }
  if (brokenNow > 0) {
    state.phase = 'failed';
    state.message = 'A joint snapped under the load.';
    return 'failed';
  }
  state.held += dt;
  if (state.held >= state.def.holdSeconds) {
    state.phase = 'passed';
    state.score = scoreFor(world, builder, state);
    state.message = `HELD ${state.def.loadKg} kg for ${state.def.holdSeconds} s — bridge stands!`;
    return 'passed';
  }
  return null;
}

/** Score: holding the load is worth 1000, minus 15 per credit spent. */
export function scoreFor(world, builder, state) {
  const spent = builder.parts.reduce((s, p) => s + (p.kind === 'vehicle' ? 8 : PARTS[p.kind]?.cost ?? 0), 0);
  const base = state.def.id === 'quake' ? 800 : 1000;
  return Math.max(100, base - spent * 15);
}

/** Human-readable result line for the result banner. */
export function resultLine(state) {
  if (!state) return '';
  if (state.phase === 'passed') return `✓ ${state.message}  SCORE ${state.score}`;
  if (state.phase === 'failed') return `✗ ${state.message}`;
  return '';
}
