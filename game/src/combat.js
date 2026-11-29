// combat.js — what happens when a fist meets a face. Hit resolution, blocking
// and chip damage, hitstop, screen shake, sparks, damage numbers, projectiles
// and the round-end check. The game state (hitstop frames, shake, particles)
// lives in one object the caller owns, so a staged screenshot can set it up
// directly.

import { moveHitbox, bodyBox, boxesOverlap, moveIsActive, MOVES } from './moves.js';
import { FLOOR_Y } from './stage.js';
import * as audio from './audio.js';

// One floating damage number.
export class DamageNumber {
  constructor(x, y, text, color) {
    this.x = x; this.y = y; this.text = text; this.color = color; this.life = 42;
  }
  update() { this.y -= 1.4; this.life--; }
}

// One spark particle from a hit.
export class Spark {
  constructor(x, y, color, big) {
    const a = Math.random() * Math.PI * 2;
    const sp = (big ? 5 : 3) + Math.random() * 4;
    this.x = x; this.y = y;
    this.vx = Math.cos(a) * sp; this.vy = Math.sin(a) * sp - 1.5;
    this.life = big ? 24 : 15;
    this.maxLife = this.life;
    this.color = color;
    this.size = big ? 7 : 4.5;
  }
  update() { this.x += this.vx; this.y += this.vy; this.vy += 0.35; this.life--; }
}

export function spawnSparks(list, x, y, color, count, big) {
  for (let i = 0; i < count; i++) list.push(new Spark(x, y, color, big));
}

// A fireball or ice shard travelling across the stage.
export class Projectile {
  constructor(owner, kind, x, y, facing) {
    this.owner = owner;
    this.kind = kind; // 'fireball' | 'shard'
    this.x = x; this.y = y;
    this.vx = facing * (kind === 'fireball' ? 7.5 : 10.5);
    this.facing = facing;
    this.damage = kind === 'fireball' ? 12 : 10;
    this.hitstun = 16;
    this.knockback = 7;
    this.hitstop = 4;
    this.dead = false;
    this.trail = [];
  }
  update() {
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 7) this.trail.shift();
    this.x += this.vx;
    if (this.x < 20 || this.x > 1260) this.dead = true;
  }
  box() { return { x: this.x - 16, y: this.y - 14, w: 32, h: 28 }; }
}

// Is the defender holding away from the attacker? That is the block.
export function isBlocking(defender, attacker, input) {
  if (!defender.onGround) return false;
  if (defender.state === 'hit' || defender.state === 'ko') return false;
  const away = attacker.x > defender.x ? -1 : 1;
  return input.heldDir() === away;
}

// Resolve one attacker's active move against the defender. Returns 'hit',
// 'block', 'ko' or null. Side effects (damage, meter, sparks, sound, shake)
// are applied here so main.js stays a thin loop.
export function resolveHits(attacker, defender, input, fx) {
  if (!attacker.move || attacker.attackHasHit) return null;
  if (!moveIsActive(attacker)) return null;
  if (attacker.move.kind === 'special') return null; // specials hit via projectile
  const box = moveHitbox(attacker, attacker.move);
  if (!boxesOverlap(box, bodyBox(defender))) return null;

  attacker.attackHasHit = true;
  const blocked = isBlocking(defender, attacker, input);
  const move = attacker.move;
  const dealt = defender.takeHit(move, attacker, blocked);
  attacker.meter = Math.min(100, attacker.meter + (blocked ? 3 : move.meter));

  const hx = defender.x - attacker.facing * 24;
  const hy = defender.y - 130;
  if (blocked) {
    spawnSparks(fx.sparks, hx, hy, '#7ec8ff', 8, false);
    fx.numbers.push(new DamageNumber(hx, hy - 20, 'BLOCK', '#9fd8ff'));
    audio.sfxBlock();
    fx.hitstop = 2;
  } else {
    spawnSparks(fx.sparks, hx, hy, attacker.def.glow, move.damage >= 8 ? 16 : 10, move.damage >= 8);
    fx.numbers.push(new DamageNumber(hx, hy - 20, String(dealt), attacker.def.light));
    if (move.kind === 'punch') audio.sfxPunch(); else audio.sfxKick();
    fx.hitstop = move.hitstop;
    if (move.damage >= 8) fx.shake = 6;
  }
  if (defender.hp <= 0) {
    fx.hitstop = 8;
    fx.shake = 10;
    audio.sfxKO();
    return 'ko';
  }
  return blocked ? 'block' : 'hit';
}

// Resolve projectiles against the fighter who did not throw them.
export function resolveProjectiles(list, target, input, fx) {
  for (const p of list) {
    if (p.dead || p.owner === target) continue;
    if (!boxesOverlap(p.box(), bodyBox(target))) continue;
    p.dead = true;
    const blocked = isBlocking(target, p.owner, input);
    const fake = { damage: p.damage, hitstun: p.hitstun, knockback: p.knockback };
    const dealt = target.takeHit(fake, p.owner, blocked);
    const hx = target.x - p.facing * 24;
    const hy = p.y;
    if (blocked) {
      spawnSparks(fx.sparks, hx, hy, '#7ec8ff', 8, false);
      fx.numbers.push(new DamageNumber(hx, hy - 20, 'BLOCK', '#9fd8ff'));
      audio.sfxBlock();
      fx.hitstop = 2;
    } else {
      spawnSparks(fx.sparks, hx, hy, p.kind === 'fireball' ? '#ff6a00' : '#5fd4ff', 14, true);
      fx.numbers.push(new DamageNumber(hx, hy - 20, String(dealt), p.kind === 'fireball' ? '#ffb03a' : '#bfefff'));
      if (p.kind === 'fireball') audio.sfxFireball(); else audio.sfxIceShard();
      fx.hitstop = p.hitstop;
      fx.shake = 5;
    }
    if (target.hp <= 0) {
      fx.hitstop = 8;
      fx.shake = 10;
      audio.sfxKO();
      return 'ko';
    }
    return blocked ? 'block' : 'hit';
  }
  return null;
}

// Launch a special's projectile at the end of the move's startup.
export function maybeSpawnProjectile(fighter, list) {
  if (!fighter.move || fighter.move.kind !== 'special') return;
  if (fighter.projectileSpawned) return;
  if (fighter.moveT < fighter.move.startup) return;
  fighter.projectileSpawned = true;
  const kind = fighter.move.projectile;
  list.push(new Projectile(
    fighter, kind,
    fighter.x + fighter.facing * 52,
    fighter.y + fighter.move.yOff,
    fighter.facing,
  ));
  if (kind === 'fireball') audio.sfxFireball(); else audio.sfxIceShard();
}

// Round bookkeeping: who won the round, and is the match over?
export function roundWinner(a, b, timeLeft) {
  if (a.hp <= 0 && b.hp <= 0) return 'draw';
  if (a.hp <= 0) return 'b';
  if (b.hp <= 0) return 'a';
  if (timeLeft <= 0) {
    if (a.hp === b.hp) return 'draw';
    return a.hp > b.hp ? 'a' : 'b';
  }
  return null;
}

export { FLOOR_Y, MOVES };
