// audio.js — every sound is synthesised with WebAudio. No audio files, no network.
// The context is created on the first key press (browsers block audio before a
// gesture), and M toggles mute. Each effect is one small function so the combat
// code can call it by name: sfxPunch, sfxKick, sfxBlock, sfxFireball, sfxKO...

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
export function isMuted() { return muted; }

// A short burst of filtered noise — the body of thuds, clinks and booms.
function noiseBurst(dur, freq, gain, type = 'lowpass') {
  const ac = ensureAudio();
  if (!ac || muted) return;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filt = ac.createBiquadFilter();
  filt.type = type;
  filt.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  src.connect(filt); filt.connect(g); g.connect(ac.destination);
  src.start();
}

// One oscillator sliding from one pitch to another — whooshes, bells, blips.
function tone(from, to, dur, gain, type = 'sine') {
  const ac = ensureAudio();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), ac.currentTime + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  osc.connect(g); g.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

export function sfxPunch() { noiseBurst(0.09, 420, 0.5); tone(190, 70, 0.09, 0.35, 'triangle'); }
export function sfxKick() { noiseBurst(0.13, 300, 0.6); tone(140, 50, 0.13, 0.45, 'triangle'); }
export function sfxBlock() { noiseBurst(0.06, 2600, 0.3, 'highpass'); tone(880, 620, 0.07, 0.18, 'square'); }
export function sfxFireball() { tone(320, 1100, 0.28, 0.22, 'sawtooth'); noiseBurst(0.25, 900, 0.18, 'bandpass'); }
export function sfxIceShard() { tone(1400, 500, 0.2, 0.2, 'sine'); noiseBurst(0.14, 3200, 0.16, 'highpass'); }
export function sfxJump() { tone(260, 520, 0.12, 0.12, 'sine'); }
export function sfxDash() { noiseBurst(0.1, 1200, 0.14, 'bandpass'); }
export function sfxSelect() { tone(660, 660, 0.06, 0.2, 'square'); tone(990, 990, 0.08, 0.2, 'square'); }
export function sfxBell() {
  tone(1244, 1244, 0.5, 0.25, 'sine');
  tone(1866, 1866, 0.4, 0.12, 'sine');
}
export function sfxKO() {
  noiseBurst(0.7, 160, 0.9);
  tone(120, 28, 0.7, 0.6, 'sine');
  tone(60, 24, 0.9, 0.5, 'triangle');
}
export function sfxRoundWin() { tone(523, 523, 0.14, 0.22, 'square'); tone(659, 659, 0.14, 0.22, 'square'); tone(784, 784, 0.3, 0.24, 'square'); }
