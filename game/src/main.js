// Jembatan Runtuh — main: boot, the fixed-timestep loop, game state, and
// the pointer/keyboard actions. The world simulates at 60 Hz whatever the
// display does; rendering interpolates nothing (Verlet positions are the
// render positions), so a screenshot after N steps is exactly reproducible.
import { FIELD, STEP, BUDGET } from './config.js';
import { createWorld, stepWorld, detonate, quake, burst, stressLevel } from './physics.js';
import { createBuilder, placePart, eraseAt, spawnVehicle, clearBuild, buttonAt, toolbarButtons, spentCredits, TOOL_KEYS } from './builder.js';
import { CHALLENGES, startChallenge, updateChallenge, resultLine } from './challenges.js';
import { render, SCREEN_TITLE, SCREEN_PLAY } from './render.js';
import { stageShot } from './shots.js';
import { createInput } from './input.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const world = createWorld(20261129);
const builder = createBuilder();

const game = {
  world,
  builder,
  mode: 'build', // 'build' | 'test'
  screen: SCREEN_TITLE,
  challenge: null,
  challengeIndex: 0,
  message: '',
  time: 0,
  drive: 0,
  best: 0,
  muted: false,
};

try {
  game.best = Number(localStorage.getItem('jembatan-runtuh.best') ?? 0) || 0;
} catch { /* storage unavailable: best stays 0 */ }

function setStatus(text) {
  statusEl.textContent = text;
}

/** Resize the canvas buffer to the window (DPR-capped) and scale the field. */
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const scale = Math.min(w / FIELD.width, h / FIELD.height);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (w - FIELD.width * scale) / 2, dpr * (h - FIELD.height * scale) / 2);
}
window.addEventListener('resize', resize);
resize();

game.selectTool = (tool) => {
  builder.tool = tool;
  audio.ensureAudio();
  audio.click();
};

game.selectChallenge = (index) => {
  game.challengeIndex = Math.max(0, Math.min(CHALLENGES.length - 1, index));
  game.message = `Challenge: ${CHALLENGES[game.challengeIndex].name} — ${CHALLENGES[game.challengeIndex].goal}`;
  setStatus(game.message);
};

game.toggleMute = () => {
  game.muted = audio.toggleMute();
  game.message = game.muted ? 'Sound off (M to unmute)' : 'Sound on';
};

game.doQuake = () => {
  if (game.screen !== SCREEN_PLAY) return;
  audio.ensureAudio();
  quake(world, 1);
  audio.thud(1);
  game.message = '⛰ QUAKE! Watch which joints give way first.';
  if (game.challenge && game.challenge.def.id === 'quake' && game.challenge.phase === 'quake-armed') {
    game.challenge.brokenAtStart = world.brokenCount;
    game.challenge.phase = 'holding';
    game.challenge.held = 0;
  }
};

game.doClear = () => {
  clearBuild(world, builder);
  game.challenge = null;
  game.mode = 'build';
  game.message = 'Cleared — a clean sky over the gorge. Build something better.';
};

game.toggleTest = () => {
  audio.ensureAudio();
  if (game.screen === SCREEN_TITLE) {
    game.screen = SCREEN_PLAY;
    game.message = 'BUILD: pick a tool (1–6), DRAG to place planks & ropes, CLICK for wheels / weights / kegs — then press ▶ TEST';
    setStatus(game.message);
    return;
  }
  if (game.mode === 'build') {
    game.mode = 'test';
    // Starting a test with a challenge selected arms it.
    if (builder.parts.length > 0) {
      game.challenge = startChallenge(world, CHALLENGES[game.challengeIndex]);
      game.message = `TEST: ${CHALLENGES[game.challengeIndex].name} — ${CHALLENGES[game.challengeIndex].goal}`;
    } else {
      game.message = 'TEST: nothing built yet — press SPACE to go back and build.';
    }
  } else {
    game.mode = 'build';
    game.challenge = null;
    // Remove the test weight so the player can rebuild cleanly.
    game.message = 'Back to BUILD — reinforce what broke, then TEST again.';
  }
  audio.click();
};

game.onPointerDown = (x, y, button) => {
  audio.ensureAudio();
  if (game.screen === SCREEN_TITLE) {
    game.screen = SCREEN_PLAY;
    game.message = 'BUILD: pick a tool (1–6), DRAG to place planks & ropes, CLICK for wheels / weights / kegs — then press ▶ TEST';
    return;
  }
  const hit = buttonAt(x, y);
  if (hit) {
    if (hit.id === 'test') { game.toggleTest(); return; }
    if (hit.id === 'quake') { game.doQuake(); return; }
    if (hit.id === 'vehicle') {
      if (game.mode !== 'build') { game.message = 'Stop the test (SPACE) before adding parts.'; return; }
      const v = spawnVehicle(world, builder);
      game.message = v ? 'Cart built on the left cliff — drive it with ← → in TEST.' : 'Not enough budget for the cart.';
      audio.click();
      return;
    }
    if (hit.kind) { game.selectTool(hit.kind); return; }
  }
  if (button === 2) {
    if (game.mode === 'build') eraseAt(world, builder, x, y);
    return;
  }
  if (game.mode === 'test') {
    // In test mode a click detonates a powder keg.
    for (const n of world.nodes) {
      if (n.bomb && Math.hypot(n.x - x, n.y - y) < 40) {
        detonate(world, n);
        audio.boom();
        game.message = '💥 BOOM! The keg blew the bridge apart.';
        return;
      }
    }
    return;
  }
  // Build mode: start a drag (spans) or place a ball part (click).
  const tool = builder.tool;
  if (tool === 'wood' || tool === 'steel' || tool === 'rope') {
    builder.drag = { x0: x, y0: y, x1: x, y1: y };
  } else {
    const ok = placePart(world, builder, tool, x, y);
    game.message = ok ? '' : 'Budget spent, or the spot is off-limits.';
    if (ok) audio.click();
  }
};

game.onPointerMove = (x, y) => {
  if (builder.drag) {
    builder.drag.x1 = x;
    builder.drag.y1 = y;
  }
};

game.onPointerUp = (x, y) => {
  if (!builder.drag) return;
  const d = builder.drag;
  builder.drag = null;
  if (game.mode !== 'build') return;
  const ok = placePart(world, builder, builder.tool, d.x0, d.y0, x, y);
  game.message = ok ? '' : 'Too short, too long, or over budget — drag 36–220 px.';
  if (ok) audio.click();
};

createInput(canvas, game);

// Seeded screenshots: ?shot=cover|collapse|vehicle|result stages the scene,
// runs the physics, and flags readiness for the screenshot driver.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(shot, game);
  game.screen = SCREEN_PLAY;
  window.__shotReady = true;
}

let last = performance.now();
let acc = 0;

function frame(now) {
  const dtMs = Math.min(now - last, 250);
  last = now;
  acc += dtMs;
  while (acc >= STEP * 1000) {
    acc -= STEP * 1000;
    game.time += STEP;
    if (game.screen === SCREEN_PLAY && game.mode === 'test') {
      const before = world.brokenCount;
      stepWorld(world, STEP, game.drive);
      if (world.brokenCount > before) audio.crack();
      if (game.challenge) {
        const result = updateChallenge(world, game.challenge, builder, STEP);
        if (result === 'passed') {
          audio.fanfare();
          game.best = Math.max(game.best, game.challenge.score);
          try { localStorage.setItem('jembatan-runtuh.best', String(game.best)); } catch { /* ignore */ }
          setStatus(resultLine(game.challenge));
        } else if (result === 'failed') {
          audio.failBuzz();
          setStatus(resultLine(game.challenge));
        }
      }
      // Thuds for hard landings.
      for (const n of world.nodes) {
        if (n.impact > 420) audio.thud(n.impact / 900);
      }
    } else if (game.screen === SCREEN_PLAY) {
      // Build mode is frozen: parts hang in the air exactly where the
      // player put them, so a bridge can be assembled before it is tested.
      // (The test run is when gravity gets its say.)
    }
  }
  render(ctx, world, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
