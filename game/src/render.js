// Jembatan Runtuh — the renderer: sky, cliffs, textured materials, dust,
// cracks, and the big legible HUD. Everything is drawn with canvas
// primitives (no image files, no network); wood gets grain lines, steel
// gets rivets, ropes sag, and stressed links show cracks before they snap,
// so the force in the simulation is visible in the picture.
import { FIELD, PALETTE, FONT, PARTS, BUDGET } from './config.js';
import { toolbarButtons, spentCredits } from './builder.js';
import { stressLevel } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.65, PALETTE.skyBottom);
  g.addColorStop(1, '#f7e8c8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Sun with rays.
  ctx.save();
  ctx.translate(1120, 110);
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,77,0.55)';
  ctx.lineWidth = 6;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + time * 0.05;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 52, Math.sin(a) * 52);
    ctx.lineTo(Math.cos(a) * 70, Math.sin(a) * 70);
    ctx.stroke();
  }
  ctx.restore();
  // Drifting clouds.
  ctx.fillStyle = PALETTE.cloud;
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + time * 12) % 1500) - 110;
    const cy = 70 + i * 38;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 40, cy + 6, 44, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCliffs(ctx) {
  // Left and right cliffs: rock face with strata, grassy top, valley floor.
  const cliffs = [
    { x: -40, y: 470, w: 420, h: 290 },
    { x: 900, y: 470, w: 420, h: 290 },
  ];
  for (const c of cliffs) {
    ctx.fillStyle = PALETTE.cliffRock;
    ctx.fillRect(c.x, c.y, c.w, c.h);
    // Strata lines.
    ctx.strokeStyle = PALETTE.cliffRockDark;
    ctx.lineWidth = 3;
    for (let yy = c.y + 34; yy < c.y + c.h; yy += 42) {
      ctx.beginPath();
      ctx.moveTo(c.x, yy);
      ctx.bezierCurveTo(c.x + c.w * 0.3, yy + 8, c.x + c.w * 0.6, yy - 8, c.x + c.w, yy + 4);
      ctx.stroke();
    }
    // Rock speckles.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 26; i++) {
      const px = c.x + ((i * 97) % c.w);
      const py = c.y + 20 + ((i * 53) % (c.h - 30));
      ctx.fillRect(px, py, 7, 5);
    }
    // Grass cap.
    ctx.fillStyle = PALETTE.cliffGrass;
    ctx.fillRect(c.x, c.y - 6, c.w, 18);
    ctx.fillStyle = PALETTE.cliffGrassDark;
    for (let gx = c.x; gx < c.x + c.w; gx += 18) {
      ctx.beginPath();
      ctx.moveTo(gx, c.y + 12);
      ctx.lineTo(gx + 9, c.y - 8);
      ctx.lineTo(gx + 18, c.y + 12);
      ctx.fill();
    }
  }
  // Valley floor.
  ctx.fillStyle = PALETTE.valley;
  ctx.fillRect(-40, 700, 1360, 60);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  for (let i = 0; i < 40; i++) ctx.fillRect((i * 173) % 1360 - 40, 706 + (i % 3) * 8, 26, 4);
  // Gap warning chevrons on both cliff edges.
  ctx.fillStyle = PALETTE.danger;
  ctx.font = `bold 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('▼ 520 m GORGE ▼', 640, 632);
}

function drawLink(ctx, link) {
  const { a, b } = link;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  if (link.type === 'rope') {
    // A rope sags between its ends.
    const sag = Math.min(26, len * 0.12);
    const mx = (a.x + b.x) / 2 + nx * 0;
    const my = (a.y + b.y) / 2 + sag;
    ctx.strokeStyle = PALETTE.rope;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
    return;
  }
  const wide = link.material === 'steel' ? 10 : 15;
  const col = link.material === 'steel' ? PALETTE.steel : PALETTE.wood;
  const dark = link.material === 'steel' ? PALETTE.steelDark : PALETTE.woodDark;
  // Body of the beam.
  ctx.strokeStyle = col;
  ctx.lineWidth = wide;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  // Grain / rivets along the beam.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.x + nx * 3, a.y + ny * 3);
  ctx.lineTo(b.x + nx * 3, b.y + ny * 3);
  ctx.stroke();
  if (link.material === 'steel') {
    ctx.fillStyle = dark;
    for (let t = 0.25; t < 1; t += 0.25) {
      ctx.beginPath();
      ctx.arc(a.x + dx * t, a.y + dy * t, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = PALETTE.woodLight;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x - nx * 3, a.y - ny * 3);
    ctx.lineTo(b.x - nx * 3, b.y - ny * 3);
    ctx.stroke();
  }
  // Joints at the ends.
  for (const n of [a, b]) {
    ctx.fillStyle = '#2c2417';
    ctx.beginPath();
    ctx.arc(n.x, n.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(n.x, n.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cracks: jagged dark lines across a damaged link, growing with damage.
  if (link.damage > 0.08 && !link.broken) {
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    ctx.strokeStyle = 'rgba(40,16,8,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const cracks = 1 + Math.floor(link.damage * 3);
    for (let i = 0; i < cracks; i++) {
      const off = (i - cracks / 2) * 10;
      const px = cx + nx * off;
      const py = cy + ny * off;
      ctx.moveTo(px - nx * 7, py - ny * 7);
      ctx.lineTo(px + 3, py - 2);
      ctx.lineTo(px + nx * 7, py + ny * 7);
    }
    ctx.stroke();
    // Red glow on a link about to snap.
    if (link.damage > 0.6) {
      ctx.strokeStyle = 'rgba(229,83,75,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
}

function drawNode(ctx, n, time) {
  if (n.kind === 'wheel' || n.wheel) {
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.spin ?? 0);
    ctx.fillStyle = '#2b2f38';
    ctx.beginPath();
    ctx.arc(0, 0, n.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c8ccd4';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = '#e8b23a';
    ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (n.radius - 4), Math.sin(a) * (n.radius - 4));
      ctx.stroke();
    }
    ctx.fillStyle = '#e8b23a';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  if (n.kind === 'weight') {
    ctx.fillStyle = '#4a4f5a';
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#20242e';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#f4f7fa';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('225', n.x, n.y - 2);
    ctx.font = `bold 10px ${FONT}`;
    ctx.fillText('kg', n.x, n.y + 12);
    ctx.textBaseline = 'alphabetic';
    return;
  }
  if (n.kind === 'bomb' || n.bomb) {
    const pulse = 1 + Math.sin(time * 6) * 0.06;
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#20242e';
    ctx.beginPath();
    ctx.arc(0, 0, n.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e5534b';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Fuse spark.
    ctx.strokeStyle = '#ffb02e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -n.radius);
    ctx.quadraticCurveTo(8, -n.radius - 12, 2, -n.radius - 18);
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(2, -n.radius - 19, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  // Plain joint node.
  ctx.fillStyle = '#2c2417';
  ctx.beginPath();
  ctx.arc(n.x, n.y, Math.max(4, n.radius * 0.6), 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const alpha = 1 - p.age / p.life;
    if (p.kind === 'debris') {
      // A snapped plank, tumbling through the air.
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = Math.min(1, alpha * 1.5);
      ctx.fillStyle = p.material === 'steel' ? PALETTE.steel : PALETTE.wood;
      ctx.fillRect(-p.len / 2, -6, p.len, 12);
      ctx.strokeStyle = p.material === 'steel' ? PALETTE.steelDark : PALETTE.woodDark;
      ctx.lineWidth = 2;
      ctx.strokeRect(-p.len / 2, -6, p.len, 12);
      ctx.restore();
      ctx.globalAlpha = 1;
      continue;
    }
    if (p.kind === 'spark') ctx.fillStyle = `rgba(255,176,46,${alpha})`;
    else if (p.kind === 'smoke') ctx.fillStyle = `rgba(90,90,90,${alpha * 0.7})`;
    else if (p.kind === 'wood') ctx.fillStyle = `rgba(176,122,62,${alpha})`;
    else if (p.kind === 'steel') ctx.fillStyle = `rgba(143,163,181,${alpha})`;
    else ctx.fillStyle = `rgba(190,170,140,${alpha * 0.85})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 2.2 : 1), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawToolbar(ctx, builder, mode, challenge) {
  // Panel behind the toolbar.
  ctx.fillStyle = 'rgba(35,42,54,0.92)';
  roundRect(ctx, 8, 8, 1264, 64, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const b of toolbarButtons()) {
    const active = builder.tool === b.kind;
    const isAction = !b.kind;
    ctx.fillStyle = active ? PALETTE.accent : isAction ? '#31405a' : '#39445a';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd94d' : PALETTE.panelEdge;
    ctx.lineWidth = active ? 3 : 1.5;
    ctx.stroke();
    ctx.fillStyle = active ? '#231a05' : PALETTE.text;
    ctx.font = `bold 17px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = b.label + (b.cost !== undefined ? `  ·${b.cost}` : '');
    ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }
  // Title + budget + mode, right under the toolbar, big and readable.
  ctx.textAlign = 'left';
  ctx.strokeStyle = 'rgba(20,28,40,0.9)';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.font = `bold 26px ${FONT}`;
  ctx.strokeText('JEMBATAN RUNTUH', 18, 110);
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('JEMBATAN RUNTUH', 18, 110);
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  const spent = spentCredits(builder.parts);
  ctx.fillText(`BUDGET ${spent}/${BUDGET}  ·  ${mode.toUpperCase()}`, 18, 136);
}

function drawHud(ctx, world, builder, game) {
  const { mode, challenge, message, time } = game;
  // Stress meter, bottom-left over the cliff (clear of the title block).
  const s = stressLevel(world);
  ctx.fillStyle = 'rgba(35,42,54,0.92)';
  roundRect(ctx, 16, 596, 282, 58, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('BRIDGE STRESS', 30, 616);
  ctx.fillStyle = '#2c3646';
  roundRect(ctx, 30, 624, 254, 16, 8);
  ctx.fill();
  ctx.fillStyle = s > 0.75 ? PALETTE.danger : s > 0.45 ? PALETTE.accent : PALETTE.good;
  roundRect(ctx, 30, 624, Math.max(8, 254 * s), 16, 8);
  ctx.fill();
  // Challenge goal banner, top-right (clear of the title block).
  if (challenge && challenge.phase !== 'passed' && challenge.phase !== 'failed') {
    ctx.fillStyle = 'rgba(35,42,54,0.92)';
    roundRect(ctx, 700, 80, 564, 58, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 19px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(challenge.def.goal, 982, 103);
    if (challenge.def.holdSeconds > 0) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 17px ${FONT}`;
      ctx.fillText(`HELD ${challenge.held.toFixed(1)} / ${challenge.def.holdSeconds} s`, 982, 127);
    }
  }
  // Result banner: the visible result of the player's construction.
  if (challenge && (challenge.phase === 'passed' || challenge.phase === 'failed')) {
    const ok = challenge.phase === 'passed';
    ctx.fillStyle = ok ? 'rgba(24,90,55,0.94)' : 'rgba(120,30,25,0.94)';
    roundRect(ctx, 290, 250, 700, 150, 16);
    ctx.fill();
    ctx.strokeStyle = ok ? PALETTE.good : PALETTE.danger;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(ok ? '★ CHALLENGE PASSED ★' : '✗ BRIDGE FAILED', 640, 310);
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(challenge.message, 640, 348);
    if (ok) {
      ctx.font = `bold 26px ${FONT}`;
      ctx.fillStyle = '#ffd94d';
      ctx.fillText(`SCORE  ${challenge.score}`, 640, 382);
    }
  }
  // Bottom help bar.
  ctx.fillStyle = 'rgba(35,42,54,0.88)';
  roundRect(ctx, 8, 664, 1264, 48, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 17px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(message || defaultHelp(mode), 640, 694);
  // Title screen overlay.
  if (game.screen === SCREEN_TITLE) {
    ctx.fillStyle = 'rgba(20,28,40,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = 'rgba(35,42,54,0.96)';
    roundRect(ctx, 290, 150, 700, 330, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.font = `bold 58px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('JEMBATAN RUNTUH', 640, 225);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('Build a bridge. Load it. Watch it fall.', 640, 268);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Drag planks, beams & ropes between the cliffs.', 640, 305);
    ctx.fillText('Press TEST, drop the 225 kg weight, drive the cart across.', 640, 334);
    ctx.fillText('Survive the quake — or blow it all up with a powder keg.', 640, 363);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText('CLICK  or press SPACE to start building', 640, 425);
    ctx.font = `17px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('1–6 tools · drag to place · right-click erases · Q quake · R clear', 640, 458);
  }
  void time;
}

function defaultHelp(mode) {
  if (mode === 'build') return 'BUILD: pick a tool (1–6), DRAG to place planks & ropes, CLICK for wheels / weights / kegs — then press ▶ TEST';
  if (mode === 'test') return 'TEST RUNNING: ← → drive the cart · click a powder keg to detonate · SPACE to go back to building';
  return 'Drag planks between the cliffs — snap to the yellow joints to connect them';
}

/** Draw one frame. `game` carries mode, screen, builder, challenge, message. */
export function render(ctx, world, game) {
  const { time } = game;
  drawSky(ctx, time);
  drawCliffs(ctx);
  for (const link of world.links) {
    if (!link.broken) drawLink(ctx, link);
  }
  for (const n of world.nodes) drawNode(ctx, n, time);
  drawParticles(ctx, world);
  // Ghost preview of the drag in progress.
  if (game.builder.drag) {
    const d = game.builder.drag;
    ctx.strokeStyle = 'rgba(255,176,46,0.9)';
    ctx.lineWidth = 5;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(d.x0, d.y0);
    ctx.lineTo(d.x1, d.y1);
    ctx.stroke();
    ctx.setLineDash([]);
    const len = Math.hypot(d.x1 - d.x0, d.y1 - d.y0);
    ctx.fillStyle = len >= 36 && len <= 220 ? PALETTE.good : PALETTE.danger;
    ctx.font = `bold 18px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(len / 10)} m`, d.x1 + 12, d.y1 - 8);
  }
  drawToolbar(ctx, game.builder, game.mode, game.challenge);
  drawHud(ctx, world, game.builder, game);
}
