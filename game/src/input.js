// input.js — keyboard state for both players, with edge detection and
// double-tap dash. The game reads this once per frame; main.js clears the
// "just pressed" edges at the end of each frame so a press fires exactly once.

const down = new Set(); // keys held right now (by event.code)
const pressed = new Set(); // keys pressed since the last frame was consumed

// Player 1: left hand. Player 2: right hand (arrows + punctuation).
export const P1_KEYS = {
  left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS',
  punch: 'KeyF', kick: 'KeyG', special: 'KeyH',
};
export const P2_KEYS = {
  left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
  punch: 'Comma', kick: 'Period', special: 'Slash',
};

export function installKeyboard(onFirstKey) {
  let gestured = false;
  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (!down.has(e.code)) pressed.add(e.code);
    down.add(e.code);
    if (!gestured) { gestured = true; onFirstKey(); }
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => { down.clear(); pressed.clear(); });
}

export function keyDown(code) { return down.has(code); }
export function keyPressed(code) { return pressed.has(code); }
// The whole set of keys pressed since the last frame — the select screen
// reads it directly so it can cycle picks on a fresh left/right press.
export function pressedKeys() { return pressed; }
export function endFrame() { pressed.clear(); }

// One player's view of the keyboard: held directions plus fresh button presses.
export class PlayerInput {
  constructor(map) {
    this.map = map;
    this.dashDir = 0; // -1 / +1 while a dash is active
    this.dashTimer = 0;
    this.lastTapDir = 0;
    this.lastTapFrame = -999;
  }

  // Which way the player is holding, -1 left, +1 right, 0 neither/both.
  heldDir() {
    const l = down.has(this.map.left) ? -1 : 0;
    const r = down.has(this.map.right) ? 1 : 0;
    return l + r;
  }

  // Called once per frame with the frame counter. Returns a fresh dash
  // direction (or 0) when the player double-tapped a direction this frame.
  pollDash(frame) {
    if (this.dashTimer > 0) this.dashTimer--;
    for (const [code, dir] of [[this.map.left, -1], [this.map.right, 1]]) {
      if (pressed.has(code)) {
        if (this.lastTapDir === dir && frame - this.lastTapFrame <= 14) {
          this.lastTapDir = 0;
          this.dashTimer = 12;
          return dir;
        }
        this.lastTapDir = dir;
        this.lastTapFrame = frame;
      }
    }
    return 0;
  }

  get jump() { return pressed.has(this.map.up); }
  get crouch() { return down.has(this.map.down); }
  get punch() { return pressed.has(this.map.punch); }
  get kick() { return pressed.has(this.map.kick); }
  get special() { return pressed.has(this.map.special); }
}

// Shared keys, read straight from the keyboard.
export function startPressed() { return pressed.has('Enter'); }
export function rematchPressed() { return pressed.has('KeyR'); }
export function mutePressed() { return pressed.has('KeyM'); }
