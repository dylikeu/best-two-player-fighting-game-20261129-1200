// fighter.js — one fighter on screen. Position, velocity, state, health and
// meter live here, plus the physics (gravity, ground, stage walls) and the
// facing rule: you always turn to look at your opponent.

import { FLOOR_Y, STAGE_LEFT, STAGE_RIGHT } from './stage.js';

export const CHARACTERS = {
  pyra: {
    id: 'pyra', name: 'PYRA', title: 'the Ember Brawler',
    walkSpeed: 3.1, jumpVel: -17.5, dashSpeed: 11,
    body: '#e8491d', dark: '#8f1d05', light: '#ffb03a', glow: '#ff6a00',
    skin: '#f2b28a', accent: '#ffd23e', hp: 100,
    blurb: 'Slow, heavy, long reach.',
  },
  glacia: {
    id: 'glacia', name: 'GLACIA', title: 'the Frost Duelist',
    walkSpeed: 4.3, jumpVel: -18.5, dashSpeed: 13,
    body: '#37b6e8', dark: '#0d5f8f', light: '#bfefff', glow: '#5fd4ff',
    skin: '#e8f4ff', accent: '#9be8ff', hp: 100,
    blurb: 'Quick jabs, fast recovery.',
  },
};

const GRAVITY = 1.15;

export class Fighter {
  constructor(charId, x, facing) {
    this.charId = charId;
    this.def = CHARACTERS[charId];
    this.x = x;
    this.y = FLOOR_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing; // 1 faces right, -1 faces left
    this.hp = this.def.hp;
    this.maxHp = this.def.hp;
    this.hpShown = this.def.hp; // the white "recent damage" trail on the bar
    this.meter = 0;
    this.roundsWon = 0;
    this.state = 'idle';
    this.stateT = 0;
    this.move = null;
    this.moveKey = null;
    this.moveT = 0;
    this.attackHasHit = false;
    this.projectileSpawned = false;
    this.hitstun = 0;
    this.blockstun = 0;
    this.blockFlash = 0; // frames left of the blue shield flash
    this.dashT = 0;
    this.dashDir = 0;
    this.walkCycle = 0; // drives the leg swing while walking
    this.ko = false;
    this.winPose = false;
  }

  get onGround() { return this.y >= FLOOR_Y; }
  get busy() { return this.state === 'attack' || this.state === 'hit' || this.state === 'ko'; }

  setState(state) {
    if (this.state !== state) { this.state = state; this.stateT = 0; }
  }

  // Face the opponent, unless knocked out or mid-attack.
  face(opponent) {
    if (this.state === 'ko' || this.state === 'attack') return;
    this.facing = opponent.x >= this.x ? 1 : -1;
  }

  // Start a dash in a direction: a short burst of speed.
  dash(dir) {
    if (!this.onGround || this.busy || this.state === 'block') return;
    this.dashDir = dir;
    this.dashT = 12;
  }

  // Take a hit. Returns the damage actually dealt (0 when blocked).
  takeHit(move, attacker, blocked) {
    if (blocked) {
      this.hp = Math.max(1, this.hp - 1); // chip damage never KOs
      this.meter = Math.min(100, this.meter + 4);
      this.blockstun = 10;
      this.blockFlash = 12;
      this.setState('block');
      return 1;
    }
    this.hp = Math.max(0, this.hp - move.damage);
    this.meter = Math.min(100, this.meter + 5);
    this.hitstun = move.hitstun;
    this.vx = attacker.facing * move.knockback * 0.55;
    if (this.hp <= 0) {
      this.ko = true;
      this.setState('ko');
      this.vx = attacker.facing * 6;
    } else {
      this.setState('hit');
    }
    return move.damage;
  }

  // One frame of physics and state timers. Movement input is applied by the
  // caller (main.js) through walk(); this only integrates and clamps.
  update() {
    this.stateT++;
    if (this.hitstun > 0) {
      this.hitstun--;
      if (this.hitstun === 0 && this.state === 'hit') this.setState('idle');
    }
    if (this.blockstun > 0) {
      this.blockstun--;
      if (this.blockstun === 0 && this.state === 'block') this.setState('idle');
    }
    if (this.blockFlash > 0) this.blockFlash--;
    if (this.dashT > 0) {
      this.dashT--;
      this.vx = this.dashDir * this.def.dashSpeed;
    } else if (this.state !== 'hit' && this.state !== 'ko') {
      this.vx *= 0.6; // friction on the ground
      if (Math.abs(this.vx) < 0.1) this.vx = 0;
    }

    if (!this.onGround || this.vy !== 0) {
      this.vy += GRAVITY;
      this.y += this.vy;
      if (this.y >= FLOOR_Y) {
        this.y = FLOOR_Y;
        this.vy = 0;
        if (this.state === 'jump') this.setState('idle');
      }
    }
    this.x += this.vx;
    if (this.x < STAGE_LEFT) this.x = STAGE_LEFT;
    if (this.x > STAGE_RIGHT) this.x = STAGE_RIGHT;

    if (this.state === 'walk') this.walkCycle += 0.35;
    // the white trail on the health bar catches up to the real health
    if (this.hpShown > this.hp) this.hpShown = Math.max(this.hp, this.hpShown - 0.6);
  }

  resetRound(x, facing) {
    this.x = x;
    this.y = FLOOR_Y;
    this.vx = 0; this.vy = 0;
    this.facing = facing;
    this.hp = this.maxHp;
    this.hpShown = this.maxHp;
    this.meter = 0;
    this.ko = false;
    this.winPose = false;
    this.hitstun = 0; this.blockstun = 0; this.blockFlash = 0;
    this.move = null; this.moveKey = null;
    this.setState('idle');
  }
}

// Keep two fighters from standing inside each other: push them apart.
export function separate(a, b) {
  const minGap = 58;
  const gap = b.x - a.x;
  if (Math.abs(gap) >= minGap || a.y < FLOOR_Y - 40 || b.y < FLOOR_Y - 40) return;
  const push = (minGap - Math.abs(gap)) / 2;
  const dir = gap >= 0 ? 1 : -1;
  a.x = Math.max(STAGE_LEFT, a.x - push * dir);
  b.x = Math.min(STAGE_RIGHT, b.x + push * dir);
}
