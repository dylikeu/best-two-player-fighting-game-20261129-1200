// moves.js — the movelists. Every move is data: how far it reaches, how long
// it takes to come out, how long it leaves you open, how hard it hits. The two
// fighters are built to feel different: Pyra is slow, heavy and long-reaching;
// Glacia is quick, light and fast to recover.

export const MOVES = {
  pyra: {
    punch: {
      name: 'Ember Jab', damage: 5, range: 78, height: 46, yOff: -128,
      startup: 4, active: 3, recovery: 9, knockback: 5, hitstun: 11,
      hitstop: 3, meter: 9, kind: 'punch',
    },
    kick: {
      name: 'Cinder Roundhouse', damage: 8, range: 112, height: 52, yOff: -96,
      startup: 8, active: 4, recovery: 15, knockback: 9, hitstun: 15,
      hitstop: 5, meter: 12, kind: 'kick',
    },
    special: {
      name: 'Fireball', damage: 12, range: 60, height: 40, yOff: -120,
      startup: 12, active: 2, recovery: 18, knockback: 7, hitstun: 16,
      hitstop: 4, meter: 0, cost: 50, kind: 'special', projectile: 'fireball',
    },
  },
  glacia: {
    punch: {
      name: 'Frost Jab', damage: 4, range: 66, height: 42, yOff: -132,
      startup: 3, active: 2, recovery: 6, knockback: 4, hitstun: 9,
      hitstop: 3, meter: 9, kind: 'punch',
    },
    kick: {
      name: 'Glacier Sweep', damage: 7, range: 96, height: 48, yOff: -88,
      startup: 6, active: 3, recovery: 11, knockback: 7, hitstun: 13,
      hitstop: 4, meter: 12, kind: 'kick',
    },
    special: {
      name: 'Ice Shard', damage: 10, range: 54, height: 36, yOff: -124,
      startup: 10, active: 2, recovery: 14, knockback: 6, hitstun: 14,
      hitstop: 4, meter: 0, cost: 50, kind: 'special', projectile: 'shard',
    },
  },
};

// The move's hitbox in world space: a rectangle in front of the attacker,
// from the fighter's feet up to the move's height.
export function moveHitbox(fighter, move) {
  const front = fighter.x + fighter.facing * 26;
  const x0 = fighter.facing === 1 ? front : front - move.range;
  return {
    x: x0, y: fighter.y + move.yOff - move.height / 2,
    w: move.range, h: move.height,
  };
}

// The defender's body box: wide when standing, short when crouching.
export function bodyBox(fighter) {
  const h = fighter.state === 'crouch' ? 118 : 186;
  return { x: fighter.x - 30, y: fighter.y - h, w: 60, h };
}

export function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// Begin a move on a fighter. Returns false when the fighter cannot act
// (already attacking, in hitstun, airborne for a ground move, or short on meter).
export function startMove(fighter, key) {
  if (fighter.state !== 'idle' && fighter.state !== 'walk' && fighter.state !== 'crouch') return false;
  const move = MOVES[fighter.charId][key];
  if (!move) return false;
  if (move.cost && fighter.meter < move.cost) return false;
  if (move.cost) fighter.meter -= move.cost;
  fighter.state = 'attack';
  fighter.moveKey = key;
  fighter.move = move;
  fighter.moveT = 0;
  fighter.attackHasHit = false;
  fighter.projectileSpawned = false;
  return true;
}

// Advance an attack by one frame. Returns 'done' when the move ends.
export function stepMove(fighter) {
  fighter.moveT++;
  const total = fighter.move.startup + fighter.move.active + fighter.move.recovery;
  if (fighter.moveT >= total) {
    fighter.state = 'idle';
    fighter.move = null;
    fighter.moveKey = null;
    return 'done';
  }
  return 'active';
}

// Is the move in its hitting window right now?
export function moveIsActive(fighter) {
  if (!fighter.move) return false;
  return fighter.moveT >= fighter.move.startup &&
    fighter.moveT < fighter.move.startup + fighter.move.active;
}
