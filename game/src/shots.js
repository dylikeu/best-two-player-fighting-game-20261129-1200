// shots.js — staged scenes for the screenshots. ?shot=start|select|play|end
// (plus &seed=1 for deterministic ash) puts the game into a fixed, readable
// frame and sets window.__shotReady when that frame is drawn, so a headless
// browser can wait for it instead of guessing a timeout.
//
// The staged frames are honest states of the real game: the fight shot is a
// real mid-fight position with a real kick landing, the KO shot is a real
// round-end state. Nothing is drawn only for the screenshot.

import { Fighter } from './fighter.js';
import { DamageNumber, spawnSparks } from './combat.js';
import { MOVES } from './moves.js';
import { FLOOR_Y } from './stage.js';

export function applyShot(game, name) {
  const params = new URLSearchParams(window.location.search);
  if (name === 'start') {
    game.state = 'TITLE';
    return;
  }
  if (name === 'select') {
    game.state = 'SELECT';
    game.sel.p1 = 'pyra';
    game.sel.p2 = 'glacia';
    game.sel.p1Ready = true;
    game.sel.p2Ready = true;
    return;
  }
  if (name === 'play') {
    // Mid-fight: Pyra's roundhouse is connecting, Glacia reels, sparks fly,
    // both bars around 60%, the timer at 42, meters part-charged.
    game.state = 'FIGHT';
    game.round = 1;
    game.timeLeft = 42;
    game.p1 = new Fighter('pyra', 520, 1);
    game.p2 = new Fighter('glacia', 640, -1);
    game.p1.hp = 62; game.p1.hpShown = 62; game.p1.meter = 38;
    game.p2.hp = 58; game.p2.hpShown = 58; game.p2.meter = 64;
    game.p1.roundsWon = 0; game.p2.roundsWon = 0;
    // Pyra mid-kick: the move is in its active window, about to land.
    game.p1.state = 'attack';
    game.p1.moveKey = 'kick';
    game.p1.move = MOVES.pyra.kick;
    game.p1.moveT = MOVES.pyra.kick.startup;
    // Glacia already reeling from the hit.
    game.p2.state = 'hit';
    game.p2.hitstun = 12;
    game.p2.hp = 58;
    spawnSparks(game.fx.sparks, 668, FLOOR_Y - 130, '#ff6a00', 16, true);
    spawnSparks(game.fx.sparks, 668, FLOOR_Y - 130, '#ffd23e', 8, false);
    game.fx.numbers.push(new DamageNumber(668, FLOOR_Y - 190, '8', '#ffb03a'));
    game.fx.shake = 0;
    game.fx.hitstop = 0;
    return;
  }
  if (name === 'end') {
    // Round end: Glacia won the round, Pyra is down, big K.O. on screen.
    game.state = 'KO';
    game.round = 2;
    game.p1 = new Fighter('pyra', 400, 1);
    game.p2 = new Fighter('glacia', 890, -1);
    game.p1.hp = 0; game.p1.hpShown = 0;
    game.p1.ko = true;
    game.p1.state = 'ko';
    game.p2.hp = 34; game.p2.hpShown = 34;
    game.p2.meter = 22;
    game.p2.winPose = true;
    game.p1.roundsWon = 0; game.p2.roundsWon = 1;
    game.koWinner = game.p2;
    game.koLoser = game.p1;
    game.matchOver = false;
    game.timeLeft = 0;
    return;
  }
  void params;
}

// After a staged frame is drawn, tell the screenshot tool it is ready.
export function markShotReady() {
  window.__shotReady = true;
}
