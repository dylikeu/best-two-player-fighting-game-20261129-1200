// main.js — ASHFALL ARENA. The game loop and the state machine:
// TITLE -> SELECT -> FIGHT -> ROUND_END -> FIGHT ... -> KO -> (R) rematch.
// One frame of logic runs per animation frame at 60 fps; hitstop freezes the
// fighters for a few frames while sparks keep flying.

import { Fighter, CHARACTERS, separate } from './fighter.js';
import { PlayerInput, P1_KEYS, P2_KEYS, installKeyboard, endFrame, pressedKeys, startPressed, rematchPressed, mutePressed } from './input.js';
import { startMove, stepMove } from './moves.js';
import { resolveHits, resolveProjectiles, maybeSpawnProjectile, roundWinner, DamageNumber } from './combat.js';
import { drawStage, AshParticles, FLOOR_Y } from './stage.js';
import { drawFighter, drawHUD, drawSparks, drawProjectiles, drawDamageNumbers, drawBanner, drawTitle, drawSelect, drawKO } from './render.js';
import { applyShot, markShotReady } from './shots.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const ROUND_TIME = 60; // seconds
const INTRO_FRAMES = 95; // "ROUND N" + "FIGHT!" before the fighters can move
const ROUND_END_FRAMES = 130;

const game = {
  state: 'TITLE',
  frame: 0,
  time: 0, // milliseconds of game time, drives bobs, flames and ash
  round: 1,
  timeLeft: ROUND_TIME,
  introT: 0,
  roundEndT: 0,
  banner: null, // { text, sub, t, color }
  sel: { p1: 'pyra', p2: 'glacia', p1Ready: false, p2Ready: false },
  p1: new Fighter('pyra', 430, 1),
  p2: new Fighter('glacia', 850, -1),
  in1: new PlayerInput(P1_KEYS),
  in2: new PlayerInput(P2_KEYS),
  fx: { sparks: [], numbers: [], projectiles: [], hitstop: 0, shake: 0 },
  ash: new AshParticles(seedFromUrl(), 90),
  koWinner: null,
  koLoser: null,
  matchOver: false,
  frozen: false, // staged screenshot: draw the same frame forever
  shotStaged: false,
  muted: false,
};

function seedFromUrl() {
  const s = new URLSearchParams(window.location.search).get('seed');
  const n = s ? parseInt(s, 10) : NaN;
  return Number.isFinite(n) ? n : 7;
}

function say(text) { if (statusEl) statusEl.textContent = text; }
function showBanner(text, sub, color) { game.banner = { text, sub: sub || '', t: 0, color: color || '#ffb03a' }; }

function startMatch() {
  game.p1 = new Fighter(game.sel.p1, 430, 1);
  game.p2 = new Fighter(game.sel.p2, 850, -1);
  game.round = 1;
  game.matchOver = false;
  startRound();
  say(`Round 1. ${game.p1.def.name} versus ${game.p2.def.name}. Fight!`);
}

function startRound() {
  game.p1.resetRound(430, 1);
  game.p2.resetRound(850, -1);
  game.fx.projectiles = [];
  game.fx.numbers = [];
  game.timeLeft = ROUND_TIME;
  game.introT = INTRO_FRAMES;
  game.state = 'FIGHT';
  showBanner(`ROUND ${game.round}`, 'GET READY', '#ffd9a8');
  audio.sfxBell();
}

function endRound(winnerKey) {
  const winner = winnerKey === 'a' ? game.p1 : game.p2;
  const loser = winnerKey === 'a' ? game.p2 : game.p1;
  if (winnerKey === 'draw') {
    showBanner('DRAW', 'NO ROUND POINT', '#e8e2da');
    game.koWinner = null;
  } else {
    winner.roundsWon++;
    game.koWinner = winner;
    game.koLoser = loser;
    showBanner(`${winner.def.name} WINS`, `ROUND ${game.round}`, winner.def.accent);
    audio.sfxRoundWin();
  }
  game.state = 'ROUND_END';
  game.roundEndT = ROUND_END_FRAMES;
  game.fx.hitstop = 0; // the KO freeze ends with the round
  say(winnerKey === 'draw' ? 'Draw round.' : `${winner.def.name} wins round ${game.round}.`);
}

function finishMatch() {
  game.matchOver = true;
  game.koWinner.winPose = true;
  game.state = 'KO';
  say(`${game.koWinner.def.name} wins the match.`);
}

// One fighter's controls for one frame. `input` is their PlayerInput,
// `other` is the opponent (for facing and blocking).
function driveFighter(f, input, other) {
  if (f.state === 'ko') return;
  if (f.hitstun > 0 || f.blockstun > 0) return;
  if (f.state === 'attack') { stepMove(f); return; }

  const dir = input.heldDir();
  const away = other.x > f.x ? -1 : 1;

  // dash on double-tap
  const dash = input.pollDash(game.frame);
  if (dash !== 0 && f.onGround) { f.dash(dash); audio.sfxDash(); return; }
  if (f.dashT > 0) return; // dash carries its own velocity

  // block: hold away from the opponent, on the ground
  if (f.onGround && dir === away && f.state !== 'jump') {
    f.setState('block');
    f.vx = 0;
  } else if (input.crouch && f.onGround) {
    f.setState('crouch');
    f.vx = 0;
  } else if (dir !== 0 && f.onGround) {
    f.setState('walk');
    f.vx = dir * f.def.walkSpeed;
  } else if (f.onGround) {
    f.setState('idle');
  }

  // jump
  if (input.jump && f.onGround && f.state !== 'block' && f.state !== 'crouch') {
    f.vy = f.def.jumpVel;
    f.setState('jump');
    audio.sfxJump();
  }

  // attacks (ground only for the special's stance; punches and kicks too)
  if (f.onGround) {
    if (input.punch) startMove(f, 'punch');
    else if (input.kick) startMove(f, 'kick');
    else if (input.special) {
      if (f.meter >= 50) startMove(f, 'special');
    }
  }
}

function updateFight() {
  // the round intro: fighters stand still under the banner
  if (game.introT > 0) {
    game.introT--;
    if (game.introT === 55) showBanner('FIGHT!', '', '#ff4d1a');
    if (game.introT === 0) game.banner = null;
    game.p1.update();
    game.p2.update();
    return;
  }

  // hitstop: the world holds its breath, sparks keep moving
  if (game.fx.hitstop > 0) {
    game.fx.hitstop--;
    for (const s of game.fx.sparks) s.update();
    for (const n of game.fx.numbers) n.update();
    return;
  }

  game.timeLeft -= 1 / 60;
  if (game.fx.shake > 0) game.fx.shake--;

  driveFighter(game.p1, game.in1, game.p2);
  driveFighter(game.p2, game.in2, game.p1);
  game.p1.face(game.p2);
  game.p2.face(game.p1);
  game.p1.update();
  game.p2.update();
  separate(game.p1, game.p2);

  maybeSpawnProjectile(game.p1, game.fx.projectiles);
  maybeSpawnProjectile(game.p2, game.fx.projectiles);
  for (const p of game.fx.projectiles) p.update();
  game.fx.projectiles = game.fx.projectiles.filter((p) => !p.dead);

  const r1 = resolveHits(game.p1, game.p2, game.in2, game.fx);
  const r2 = resolveHits(game.p2, game.p1, game.in1, game.fx);
  const r3 = resolveProjectiles(game.fx.projectiles, game.p1, game.in1, game.fx);
  const r4 = resolveProjectiles(game.fx.projectiles, game.p2, game.in2, game.fx);
  const ko = r1 === 'ko' || r2 === 'ko' || r3 === 'ko' || r4 === 'ko';

  for (const s of game.fx.sparks) s.update();
  game.fx.sparks = game.fx.sparks.filter((s) => s.life > 0);
  for (const n of game.fx.numbers) n.update();
  game.fx.numbers = game.fx.numbers.filter((n) => n.life > 0);

  const winner = ko ? roundWinner(game.p1, game.p2, game.timeLeft) : roundWinner(game.p1, game.p2, game.timeLeft);
  if (winner) endRound(winner);
}

function updateSelect() {
  const sel = game.sel;
  const fresh = pressedKeys();
  // confirm / un-confirm with the punch button
  if (fresh.has(P1_KEYS.punch) || fresh.has(P1_KEYS.kick)) { sel.p1Ready = !sel.p1Ready; audio.sfxSelect(); }
  if (fresh.has(P2_KEYS.punch) || fresh.has(P2_KEYS.kick)) { sel.p2Ready = !sel.p2Ready; audio.sfxSelect(); }
  // cycle the pick on a fresh left/right press (only while not ready)
  if (!sel.p1Ready && (fresh.has(P1_KEYS.left) || fresh.has(P1_KEYS.right))) {
    sel.p1 = sel.p1 === 'pyra' ? 'glacia' : 'pyra';
    audio.sfxSelect();
  }
  if (!sel.p2Ready && (fresh.has(P2_KEYS.left) || fresh.has(P2_KEYS.right))) {
    sel.p2 = sel.p2 === 'pyra' ? 'glacia' : 'pyra';
    audio.sfxSelect();
  }
  if (startPressed() && sel.p1Ready && sel.p2Ready) startMatch();
}

function update() {
  game.frame++;
  game.time += 1000 / 60;
  if (game.banner) game.banner.t++;
  game.ash.update(game.time);

  if (mutePressed()) {
    game.muted = audio.toggleMute();
    say(game.muted ? 'Sound muted.' : 'Sound on.');
  }

  if (game.state === 'TITLE') {
    if (startPressed()) {
      game.state = 'SELECT';
      game.sel = { p1: 'pyra', p2: 'glacia', p1Ready: false, p2Ready: false };
      audio.sfxSelect();
      say('Choose your fighter.');
    }
  } else if (game.state === 'SELECT') {
    updateSelect();
  } else if (game.state === 'FIGHT') {
    updateFight();
  } else if (game.state === 'ROUND_END') {
    game.roundEndT--;
    game.p1.update();
    game.p2.update();
    if (game.roundEndT <= 0) {
      if (game.koWinner && game.koWinner.roundsWon >= 2) finishMatch();
      else if (game.koWinner === null) { game.round++; startRound(); }
      else { game.round++; startRound(); }
    }
  } else if (game.state === 'KO') {
    if (rematchPressed() || startPressed()) {
      game.sel.p1Ready = false;
      game.sel.p2Ready = false;
      game.state = 'SELECT';
      say('Choose your fighter.');
    }
  }
}

function draw() {
  ctx.save();
  if (game.fx.shake > 0) {
    const s = game.fx.shake;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawStage(ctx, game.time, game.ash);

  if (game.state === 'TITLE') {
    // the two fighters stand either side of the logo
    const t1 = new Fighter('pyra', 285, 1);
    const t2 = new Fighter('glacia', 995, -1);
    drawFighter(ctx, t1, game.time);
    drawFighter(ctx, t2, game.time);
    drawTitle(ctx, game.time);
  } else if (game.state === 'SELECT') {
    drawSelect(ctx, game.sel, game.time);
  } else {
    drawFighter(ctx, game.p1, game.time);
    drawFighter(ctx, game.p2, game.time);
    drawProjectiles(ctx, game.fx.projectiles);
    drawSparks(ctx, game.fx.sparks);
    drawDamageNumbers(ctx, game.fx.numbers);
    if (game.state === 'FIGHT' || game.state === 'ROUND_END') {
      drawHUD(ctx, game.p1, game.p2, game.timeLeft, game.round, game.time);
    }
    if (game.banner && (game.state === 'FIGHT' || game.state === 'ROUND_END')) {
      drawBanner(ctx, game.banner.text, game.banner.sub, game.banner.t, game.banner.color);
    }
    if (game.state === 'KO' && game.koWinner) {
      drawKO(ctx, game.koWinner, game.koLoser, game.matchOver, game.time);
    }
  }
  if (game.muted) {
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#cbb9a8';
    ctx.fillText('MUTED — M TO UNMUTE', 1264, 782);
  }
  ctx.restore();
}

function loop() {
  if (!game.frozen) {
    update();
    draw();
    endFrame();
  }
  requestAnimationFrame(loop);
}

installKeyboard(() => audio.ensureAudio());

// Stage a screenshot scene from the URL, then freeze on the staged frame.
const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam) {
  applyShot(game, shotParam);
  game.frozen = true;
  game.shotStaged = true;
}

// Debug handle for automated play-testing (headless Chrome + CDP).
// Reading game state through it never changes the game.
window.__game = game;

draw();
if (game.shotStaged) markShotReady();
requestAnimationFrame(loop);

export { game };
