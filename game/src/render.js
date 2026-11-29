// render.js — everything the player sees: the two fighters (each with a
// distinct silhouette and colour), the HUD (health, timer, pips, meter), hit
// sparks, damage numbers, projectiles, banners and the title / select / KO
// screens. All art is drawn in code with canvas paths.

import { FLOOR_Y } from './stage.js';
import { CHARACTERS } from './fighter.js';
import { MOVES } from './moves.js';

const W = 1280, H = 800;

// ---- small drawing helpers -------------------------------------------------

function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function ball(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function outlinedText(ctx, text, x, y, font, fill, stroke = '#120606', lw = 8) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

// ---- fighters ---------------------------------------------------------------

// Draw one fighter. Local space: feet at (0, 0), up is -y, +x faces the
// opponent (the caller flips with scale(facing, 1)).
export function drawFighter(ctx, f, time) {
  const d = f.def;
  const bulky = f.charId === 'pyra';
  const squash = f.state === 'crouch' ? 0.68 : 1;
  const bob = f.state === 'idle' ? Math.sin(time * 0.004 + f.x) * 2.5 : 0;
  const hipY = -96 * squash + bob;
  const shoulderY = -150 * squash + bob;
  const headY = -174 * squash + bob;
  const headR = bulky ? 22 : 19;

  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.facing, 1);

  // ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath(); ctx.ellipse(0, 2, 52, 9, 0, 0, Math.PI * 2); ctx.fill();

  if (f.state === 'ko') { drawKoPose(ctx, f, d, bulky); ctx.restore(); return; }

  // lean: hit reels backwards, kick leans back, block leans into the guard
  let lean = 0;
  if (f.state === 'hit') lean = -0.24;
  else if (f.state === 'attack' && f.moveKey === 'kick') lean = -0.16;
  else if (f.state === 'block') lean = 0.1;
  else if (f.state === 'jump') lean = 0.08;
  ctx.rotate(lean);

  const swing = f.state === 'walk' ? Math.sin(f.walkCycle) * 20 : 0;
  const tucked = f.state === 'jump';
  const airLift = tucked ? -34 : 0;

  // --- back leg (darker) ---
  const backFootX = -16 - swing * 0.6;
  const backFootY = airLift * 0.7;
  limb(ctx, 0, hipY, -10, (hipY + backFootY) / 2 + 6, bulky ? 17 : 12, d.dark);
  limb(ctx, -10, (hipY + backFootY) / 2 + 6, backFootX, backFootY, bulky ? 15 : 10, d.dark);

  // --- back arm (darker) ---
  const backHandX = -14, backHandY = shoulderY + 42;
  limb(ctx, 0, shoulderY, -8, shoulderY + 22, bulky ? 15 : 10, d.dark);
  limb(ctx, -8, shoulderY + 22, backHandX, backHandY, bulky ? 13 : 9, d.dark);

  // --- torso ---
  ctx.fillStyle = d.body;
  ctx.beginPath();
  if (bulky) {
    ctx.moveTo(-34, hipY + 6);
    ctx.quadraticCurveTo(-38, shoulderY + 10, -26, shoulderY - 4);
    ctx.lineTo(26, shoulderY - 4);
    ctx.quadraticCurveTo(38, shoulderY + 10, 34, hipY + 6);
    ctx.quadraticCurveTo(0, hipY + 16, -34, hipY + 6);
  } else {
    ctx.moveTo(-22, hipY + 6);
    ctx.quadraticCurveTo(-26, shoulderY + 8, -17, shoulderY - 2);
    ctx.lineTo(17, shoulderY - 2);
    ctx.quadraticCurveTo(26, shoulderY + 8, 22, hipY + 6);
    ctx.quadraticCurveTo(0, hipY + 12, -22, hipY + 6);
  }
  ctx.fill();
  // chest light
  ctx.fillStyle = d.light;
  ctx.globalAlpha = 0.35;
  ctx.beginPath(); ctx.ellipse(6, shoulderY + 26, bulky ? 16 : 10, 22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  // belt
  ctx.fillStyle = d.dark;
  ctx.fillRect(-30, hipY - 2, 60, 10);
  ball(ctx, 0, hipY + 3, 6, d.accent);

  // --- front leg ---
  const frontFootX = 16 + swing * 0.6;
  const frontFootY = airLift;
  limb(ctx, 0, hipY, 10, (hipY + frontFootY) / 2 + 6, bulky ? 18 : 13, d.body);
  limb(ctx, 10, (hipY + frontFootY) / 2 + 6, frontFootX, frontFootY, bulky ? 16 : 11, d.body);
  // foot
  ball(ctx, frontFootX + 4, frontFootY - 2, bulky ? 9 : 7, d.dark);

  // --- front arm: depends on the pose ---
  const armW = bulky ? 16 : 11;
  if (f.state === 'attack' && f.moveKey === 'punch') {
    // arm driven straight out
    limb(ctx, 0, shoulderY, 34, shoulderY + 4, armW, d.body);
    limb(ctx, 34, shoulderY + 4, 72, shoulderY + 2, armW - 2, d.body);
    ball(ctx, 76, shoulderY + 2, bulky ? 12 : 9, d.glow);
  } else if (f.state === 'attack' && f.moveKey === 'special') {
    // both hands forward, energy gathering between them
    limb(ctx, 0, shoulderY, 30, shoulderY - 6, armW, d.body);
    limb(ctx, 30, shoulderY - 6, 56, shoulderY - 10, armW - 2, d.body);
    const orbR = 8 + Math.min(10, f.moveT);
    const orb = ctx.createRadialGradient(64, shoulderY - 10, 2, 64, shoulderY - 10, orbR + 10);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(0.4, d.glow);
    orb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(64, shoulderY - 10, orbR + 10, 0, Math.PI * 2); ctx.fill();
  } else if (f.state === 'block') {
    // forearms crossed in front of the chest
    limb(ctx, 0, shoulderY, 26, shoulderY + 26, armW, d.body);
    limb(ctx, 26, shoulderY + 26, 40, shoulderY + 2, armW - 2, d.body);
    limb(ctx, -6, shoulderY + 4, 22, shoulderY + 30, armW - 2, d.dark);
  } else if (f.winPose) {
    // winner: front fist raised high
    limb(ctx, 0, shoulderY, 22, shoulderY - 34, armW, d.body);
    limb(ctx, 22, shoulderY - 34, 30, shoulderY - 62, armW - 2, d.body);
    ball(ctx, 30, shoulderY - 66, bulky ? 12 : 9, d.glow);
  } else if (f.state === 'hit') {
    // arms thrown up and back
    limb(ctx, 0, shoulderY, -18, shoulderY - 26, armW, d.body);
    limb(ctx, -18, shoulderY - 26, -34, shoulderY - 44, armW - 2, d.body);
  } else {
    // idle / walk guard: fist held up near the chin
    const guardBob = Math.sin(time * 0.004 + f.x) * 2;
    limb(ctx, 0, shoulderY, 20, shoulderY + 18, armW, d.body);
    limb(ctx, 20, shoulderY + 18, 30, shoulderY - 12 + guardBob, armW - 2, d.body);
    ball(ctx, 30, shoulderY - 14 + guardBob, bulky ? 11 : 8, d.glow);
  }

  // --- attack kick: front leg driven straight out (drawn over the torso) ---
  if (f.state === 'attack' && f.moveKey === 'kick') {
    limb(ctx, 0, hipY, 44, hipY - 6, bulky ? 18 : 13, d.body);
    limb(ctx, 44, hipY - 6, 92, hipY - 10, bulky ? 15 : 11, d.body);
    ball(ctx, 96, hipY - 10, bulky ? 10 : 8, d.dark);
  }

  // --- head ---
  ball(ctx, 2, headY, headR, d.skin);
  // eyes: determined glare toward the opponent
  ball(ctx, 10, headY - 2, 2.6, '#1a0c08');
  ball(ctx, 18, headY - 2, 2.2, '#1a0c08');
  // brow
  ctx.strokeStyle = '#1a0c08';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(5, headY - 8); ctx.lineTo(20, headY - 6); ctx.stroke();

  if (bulky) {
    // ember plume: three flame spikes on top of the head
    ctx.fillStyle = d.glow;
    ctx.beginPath();
    ctx.moveTo(-16, headY - 14);
    ctx.quadraticCurveTo(-20, headY - 42, -6, headY - 30);
    ctx.quadraticCurveTo(-2, headY - 48, 4, headY - 30);
    ctx.quadraticCurveTo(12, headY - 44, 18, headY - 14);
    ctx.quadraticCurveTo(0, headY - 22, -16, headY - 14);
    ctx.fill();
    // glowing fist wrap
    ctx.fillStyle = d.accent;
    ctx.globalAlpha = 0.8;
    ctx.beginPath(); ctx.arc(30, shoulderY - 14, 4, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    // frost crystal hair: pale spikes swept back
    ctx.fillStyle = d.light;
    ctx.beginPath();
    ctx.moveTo(-14, headY - 12);
    ctx.lineTo(-30, headY - 34);
    ctx.lineTo(-16, headY - 26);
    ctx.lineTo(-24, headY - 46);
    ctx.lineTo(-6, headY - 28);
    ctx.lineTo(2, headY - 44);
    ctx.lineTo(10, headY - 24);
    ctx.lineTo(18, headY - 12);
    ctx.quadraticCurveTo(0, headY - 20, -14, headY - 12);
    ctx.fill();
    // frost trail sparkle at the feet
    ctx.fillStyle = 'rgba(191, 239, 255, 0.7)';
    for (let i = 0; i < 3; i++) {
      const px = -20 - i * 14 + Math.sin(time * 0.003 + i) * 4;
      ball(ctx, px, -6 - i * 3, 2.5, 'rgba(191, 239, 255, 0.7)');
    }
  }

  // block shield flash: a blue arc in front of the fighter
  if (f.blockFlash > 0) {
    ctx.strokeStyle = `rgba(126, 200, 255, ${0.4 + 0.5 * (f.blockFlash / 12)})`;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(34, -110, 62, -Math.PI * 0.45, Math.PI * 0.45); ctx.stroke();
    ctx.fillStyle = 'rgba(126, 200, 255, 0.18)';
    ctx.beginPath(); ctx.arc(34, -110, 62, -Math.PI * 0.45, Math.PI * 0.45); ctx.fill();
  }

  ctx.restore();
}

// Knocked out: lying flat on the floor, head away from the opponent.
function drawKoPose(ctx, f, d, bulky) {
  ctx.fillStyle = d.body;
  ctx.beginPath();
  ctx.ellipse(-48, -20, 52, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  // legs stretched out toward the opponent
  limb(ctx, 4, -20, 34, -10, bulky ? 15 : 11, d.dark);
  limb(ctx, 4, -22, 30, -28, bulky ? 14 : 10, d.body);
  // head, eyes closed (X)
  ball(ctx, -108, -20, bulky ? 21 : 18, d.skin);
  ctx.strokeStyle = '#1a0c08';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-114, -26); ctx.lineTo(-104, -16);
  ctx.moveTo(-104, -26); ctx.lineTo(-114, -16);
  ctx.stroke();
  // arm flopped across the chest
  limb(ctx, -60, -30, -30, -34, bulky ? 13 : 9, d.body);
  if (bulky) {
    ctx.fillStyle = d.glow;
    ctx.beginPath();
    ctx.moveTo(-124, -34);
    ctx.quadraticCurveTo(-128, -56, -114, -44);
    ctx.quadraticCurveTo(-108, -58, -102, -40);
    ctx.quadraticCurveTo(-96, -50, -94, -32);
    ctx.quadraticCurveTo(-108, -38, -124, -34);
    ctx.fill();
  } else {
    ctx.fillStyle = d.light;
    ctx.beginPath();
    ctx.moveTo(-122, -32); ctx.lineTo(-138, -52); ctx.lineTo(-122, -44);
    ctx.lineTo(-128, -62); ctx.lineTo(-108, -44); ctx.lineTo(-96, -56);
    ctx.lineTo(-94, -32);
    ctx.closePath(); ctx.fill();
  }
}

// ---- HUD --------------------------------------------------------------------

function healthBar(ctx, x, y, w, h, frac, shownFrac, grad, flip) {
  ctx.fillStyle = 'rgba(8, 4, 6, 0.85)';
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = '#3d0d12';
  ctx.fillRect(x, y, w, h);
  // white trail of recent damage, then the live health on top of it
  const shownW = w * Math.max(0, Math.min(1, shownFrac));
  const liveW = w * Math.max(0, Math.min(1, frac));
  ctx.fillStyle = '#f5ede0';
  if (flip) ctx.fillRect(x + w - shownW, y, shownW, h);
  else ctx.fillRect(x, y, shownW, h);
  const g = ctx.createLinearGradient(x, y, x + (flip ? -w : w), y);
  g.addColorStop(0, grad[0]);
  g.addColorStop(1, grad[1]);
  ctx.fillStyle = g;
  if (flip) ctx.fillRect(x + w - liveW, y, liveW, h);
  else ctx.fillRect(x, y, liveW, h);
  ctx.strokeStyle = '#120606';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
}

function meterBar(ctx, x, y, w, meter, label, accent, alignRight) {
  ctx.fillStyle = 'rgba(8, 4, 6, 0.85)';
  ctx.fillRect(x - 2, y - 2, w + 4, 14);
  ctx.fillStyle = '#221a18';
  ctx.fillRect(x, y, w, 10);
  const fill = ctx.createLinearGradient(x, y, x + w, y);
  fill.addColorStop(0, accent);
  fill.addColorStop(1, '#ffffff');
  ctx.fillStyle = fill;
  const mw = (w * Math.min(100, meter)) / 100;
  if (alignRight) ctx.fillRect(x + w - mw, y, mw, 10);
  else ctx.fillRect(x, y, mw, 10);
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  if (alignRight) {
    ctx.textAlign = 'right';
    ctx.fillStyle = meter >= 50 ? accent : '#cbb9a8';
    ctx.fillText(meter >= 50 ? 'SPECIAL READY' : label, x + w, y + 24);
  } else {
    ctx.textAlign = 'left';
    ctx.fillStyle = meter >= 50 ? accent : '#cbb9a8';
    ctx.fillText(meter >= 50 ? 'SPECIAL READY' : label, x, y + 24);
  }
}

export function drawHUD(ctx, a, b, timeLeft, round, time) {
  // health bars
  healthBar(ctx, 56, 34, 500, 26, a.hp / a.maxHp, a.hpShown / a.maxHp, ['#ffb03a', '#e8491d'], false);
  healthBar(ctx, 724, 34, 500, 26, b.hp / b.maxHp, b.hpShown / b.maxHp, ['#5fd4ff', '#1d7fb8'], true);
  // names
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd9a8';
  ctx.fillText('P1 · PYRA', 56, 78);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#bfefff';
  ctx.fillText('GLACIA · P2', 1224, 78);
  // timer box
  ctx.fillStyle = 'rgba(8, 4, 6, 0.85)';
  ctx.fillRect(590, 26, 100, 56);
  ctx.strokeStyle = '#ffb03a';
  ctx.lineWidth = 3;
  ctx.strokeRect(590, 26, 100, 56);
  outlinedText(ctx, String(Math.max(0, Math.ceil(timeLeft))), 640, 56, 'bold 40px Arial, sans-serif', '#ffffff', '#120606', 6);
  // round pips under the timer: P1's pair on the left, P2's on the right
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = a.roundsWon > i ? '#ffb03a' : 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(606 + i * 22, 98, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#120606'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = b.roundsWon > i ? '#5fd4ff' : 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(652 + i * 22, 98, 8, 0, Math.PI * 2); ctx.fill();
    ctx.stroke();
  }
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cbb9a8';
  ctx.fillText(`ROUND ${round}`, 640, 122);
  // meters at the bottom corners
  meterBar(ctx, 56, 748, 320, a.meter, 'METER — H FOR FIREBALL', a.def.accent, false);
  meterBar(ctx, 904, 748, 320, b.meter, 'METER — / FOR ICE SHARD', b.def.accent, true);
}

// ---- effects ------------------------------------------------------------------

export function drawSparks(ctx, sparks) {
  for (const s of sparks) {
    ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2); ctx.fill();
    // star spikes on the bigger sparks
    if (s.size >= 5) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x - s.size * 2, s.y); ctx.lineTo(s.x + s.size * 2, s.y);
      ctx.moveTo(s.x, s.y - s.size * 2); ctx.lineTo(s.x, s.y + s.size * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export function drawProjectiles(ctx, list) {
  for (const p of list) {
    // fading trail
    for (let i = 0; i < p.trail.length; i++) {
      const t = p.trail[i];
      ctx.globalAlpha = (i / p.trail.length) * 0.45;
      ctx.fillStyle = p.kind === 'fireball' ? '#ff6a00' : '#5fd4ff';
      ctx.beginPath(); ctx.arc(t.x, t.y, 10 - i, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 22);
    if (p.kind === 'fireball') {
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, '#ffb03a');
      g.addColorStop(1, 'rgba(232, 73, 29, 0)');
    } else {
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, '#bfefff');
      g.addColorStop(1, 'rgba(55, 182, 232, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, 22, 0, Math.PI * 2); ctx.fill();
    // shard spikes / fireball core
    if (p.kind === 'shard') {
      ctx.fillStyle = '#dff6ff';
      ctx.beginPath();
      ctx.moveTo(p.x + p.facing * 20, p.y);
      ctx.lineTo(p.x, p.y - 8);
      ctx.lineTo(p.x - p.facing * 12, p.y);
      ctx.lineTo(p.x, p.y + 8);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function drawDamageNumbers(ctx, numbers) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const n of numbers) {
    ctx.globalAlpha = Math.min(1, n.life / 18);
    outlinedText(ctx, n.text, n.x, n.y, 'bold 26px Arial, sans-serif', n.color, '#120606', 5);
  }
  ctx.globalAlpha = 1;
}

// Big centre banner with a pop-in. t counts frames since the banner appeared.
export function drawBanner(ctx, text, sub, t, color = '#ffb03a') {
  const pop = t < 8 ? 1 + (8 - t) * 0.06 : 1;
  ctx.save();
  ctx.translate(640, 300);
  ctx.scale(pop, pop);
  ctx.globalAlpha = t < 4 ? t / 4 : 1;
  outlinedText(ctx, text, 0, 0, 'bold 110px Arial Black, Arial, sans-serif', color, '#120606', 14);
  if (sub) outlinedText(ctx, sub, 0, 84, 'bold 34px Arial, sans-serif', '#ffffff', '#120606', 7);
  ctx.restore();
  ctx.globalAlpha = 1;
}

// ---- screens ------------------------------------------------------------------

export function drawTitle(ctx, time) {
  outlinedText(ctx, 'ASHFALL', 640, 190, 'bold 118px Arial Black, Arial, sans-serif', '#ff7a1a', '#120606', 12);
  outlinedText(ctx, 'ARENA', 640, 300, 'bold 118px Arial Black, Arial, sans-serif', '#5fd4ff', '#120606', 12);
  outlinedText(ctx, 'EMBER  vs  FROST', 640, 392, 'bold 34px Arial, sans-serif', '#ffd9a8', '#120606', 6);
  outlinedText(ctx, 'PYRA  ·  GLACIA', 640, 436, 'bold 24px Arial, sans-serif', '#e8e2da', '#120606', 5);
  if (Math.floor(time / 30) % 2 === 0) {
    outlinedText(ctx, 'PRESS ENTER', 640, 520, 'bold 40px Arial, sans-serif', '#ffffff', '#120606', 7);
  }
  // controls, two columns
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd9a8';
  ctx.fillText('P1 — PYRA', 330, 606);
  ctx.fillStyle = '#e8e2da';
  ctx.fillText('A / D move · W jump · S crouch', 330, 636);
  ctx.fillText('F punch · G kick · H fireball', 330, 664);
  ctx.fillText('hold away to block · double-tap to dash', 330, 692);
  ctx.fillStyle = '#bfefff';
  ctx.fillText('P2 — GLACIA', 700, 606);
  ctx.fillStyle = '#e8e2da';
  ctx.fillText('← / → move · ↑ jump · ↓ crouch', 700, 636);
  ctx.fillText(', punch · . kick · / ice shard', 700, 664);
  ctx.fillText('hold away to block · double-tap to dash', 700, 692);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cbb9a8';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText('BEST OF 3 ROUNDS · 60 SECONDS · M MUTE · R REMATCH', 640, 748);
}

export function drawSelect(ctx, sel, time) {
  outlinedText(ctx, 'CHOOSE YOUR FIGHTER', 640, 96, 'bold 54px Arial Black, Arial, sans-serif', '#ffd9a8', '#120606', 9);
  const panels = [
    { x: 150, side: 'P1', pick: sel.p1, confirm: sel.p1Ready, keys: 'A / D CHOOSE · F CONFIRM', accent: '#ffb03a' },
    { x: 730, side: 'P2', pick: sel.p2, confirm: sel.p2Ready, keys: '← / → CHOOSE · , CONFIRM', accent: '#5fd4ff' },
  ];
  for (const p of panels) {
    const def = CHARACTERS[p.pick];
    // panel card
    ctx.fillStyle = 'rgba(8, 4, 6, 0.72)';
    ctx.fillRect(p.x, 140, 400, 560);
    ctx.strokeStyle = p.confirm ? def.accent : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = p.confirm ? 5 : 2;
    ctx.strokeRect(p.x, 140, 400, 560);
    // portrait: the fighter drawn large, feet planted at the card's floor line
    ctx.save();
    ctx.translate(p.x + 200, 468);
    ctx.scale(1.12, 1.12);
    drawFighter(ctx, portraitFighter(p.pick), time);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.fillStyle = def.accent;
    ctx.fillText(def.name, p.x + 200, 500);
    ctx.font = 'italic bold 20px Arial, sans-serif';
    ctx.fillStyle = '#e8e2da';
    ctx.fillText(def.title, p.x + 200, 530);
    ctx.font = '15px Arial, sans-serif';
    ctx.fillStyle = '#cbb9a8';
    ctx.fillText(def.blurb, p.x + 200, 556);
    // movelist
    ctx.textAlign = 'left';
    ctx.font = 'bold 17px Arial, sans-serif';
    const moves = MOVES[p.pick];
    let my = 592;
    for (const key of ['punch', 'kick', 'special']) {
      const m = moves[key];
      ctx.fillStyle = '#e8e2da';
      ctx.fillText(`${m.name} — ${m.damage} dmg`, p.x + 36, my);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#cbb9a8';
      ctx.fillText(m.cost ? `cost ${m.cost} meter` : `reach ${m.range}`, p.x + 364, my);
      ctx.textAlign = 'left';
      my += 22;
    }
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillStyle = p.confirm ? '#8dff9a' : p.accent;
    ctx.fillText(p.confirm ? 'READY!' : p.keys, p.x + 200, 672);
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillStyle = p.accent;
    ctx.fillText(p.side, p.x + 200, 168);
  }
  outlinedText(ctx, 'PRESS ENTER WHEN BOTH ARE READY', 640, 744, 'bold 20px Arial, sans-serif', '#ffffff', '#120606', 5);
}

// A throwaway fighter used only to pose a portrait on the select screen.
// Drawn at the local origin: the caller translates it onto the card.
function portraitFighter(charId) {
  return {
    charId, def: CHARACTERS[charId], x: 0, y: 0,
    facing: charId === 'pyra' ? 1 : -1,
    state: 'idle', stateT: 0, move: null, moveKey: null, moveT: 0,
    walkCycle: 0, blockFlash: 0, winPose: false, vx: 0, vy: 0,
  };
}

export function drawKO(ctx, winner, loser, matchOver, time) {
  ctx.fillStyle = 'rgba(10, 4, 6, 0.55)';
  ctx.fillRect(0, 0, W, H);
  outlinedText(ctx, 'K.O.', 640, 240, 'bold 170px Arial Black, Arial, sans-serif', '#ff4d1a', '#120606', 16);
  outlinedText(ctx, `${winner.def.name} WINS`, 640, 380, 'bold 56px Arial Black, Arial, sans-serif', winner.def.accent, '#120606', 10);
  outlinedText(
    ctx,
    matchOver ? `${winner.def.name} TAKES THE MATCH ${winner.roundsWon} — ${loser.roundsWon}` : `ROUND TO ${winner.def.name}  ·  ${winner.roundsWon} — ${loser.roundsWon}`,
    640, 452, 'bold 24px Arial, sans-serif', '#ffffff', '#120606', 6,
  );
  if (Math.floor(time / 30) % 2 === 0) {
    outlinedText(ctx, matchOver ? 'PRESS R FOR REMATCH' : 'GET READY…', 640, 520, 'bold 30px Arial, sans-serif', '#ffffff', '#120606', 6);
  }
}

export { W, H };
