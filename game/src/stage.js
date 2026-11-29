// stage.js — the volcanic arena at dusk: sky, volcano, lava river, torches, falling ash.
// Everything here is drawn in code; nothing is loaded from disk or the network.
// Ash falls from a small seeded generator so a staged screenshot looks the same
// every time it is taken with the same seed.

export const FLOOR_Y = 648; // top of the rock floor; fighters stand on this line
export const STAGE_LEFT = 70;
export const STAGE_RIGHT = 1210;

// Tiny deterministic generator (mulberry32). One stream per seed, no Math.random
// inside the draw path, so ?seed=1 screenshots are reproducible.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Falling ash + rising embers. Each flake drifts down slowly and sways sideways.
export class AshParticles {
  constructor(seed, count) {
    const rng = makeRng(seed);
    this.flakes = [];
    for (let i = 0; i < count; i++) {
      this.flakes.push({
        x: rng() * 1280,
        y: rng() * 800,
        r: 1 + rng() * 2.6,
        fall: 0.35 + rng() * 0.9,
        sway: 0.4 + rng() * 1.1,
        phase: rng() * Math.PI * 2,
        ember: rng() < 0.22, // a few flakes glow orange instead of grey
      });
    }
  }
  update(time) {
    for (const f of this.flakes) {
      f.y += f.fall;
      f.x += Math.sin(time * 0.001 + f.phase) * f.sway * 0.35;
      if (f.y > 812) { f.y = -8; f.x = (f.x + 137) % 1280; }
      if (f.x < -8) f.x = 1288;
      if (f.x > 1288) f.x = -8;
    }
  }
  draw(ctx) {
    for (const f of this.flakes) {
      if (f.ember) {
        ctx.fillStyle = 'rgba(255, 150, 60, 0.85)';
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(200, 190, 185, 0.5)';
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

// One torch: a stone post with a living flame. The flame wobbles with time.
function drawTorch(ctx, x, time) {
  ctx.save();
  ctx.translate(x, FLOOR_Y);
  // warm glow behind the flame
  const glow = ctx.createRadialGradient(0, -118, 4, 0, -118, 66);
  glow.addColorStop(0, 'rgba(255, 170, 60, 0.5)');
  glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, -118, 66, 0, Math.PI * 2); ctx.fill();
  // stone post
  ctx.fillStyle = '#3a2c26';
  ctx.fillRect(-7, -96, 14, 96);
  ctx.fillStyle = '#54423a';
  ctx.fillRect(-11, -100, 22, 10);
  // flame: two teardrops, the inner one brighter, swaying with time
  const wob = Math.sin(time * 0.006 + x) * 3;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.moveTo(wob, -152);
  ctx.quadraticCurveTo(16 + wob, -128, 7 + wob, -104);
  ctx.quadraticCurveTo(0, -96, -7 + wob, -104);
  ctx.quadraticCurveTo(-16 + wob, -128, wob, -152);
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(wob * 0.6, -138);
  ctx.quadraticCurveTo(9 + wob * 0.6, -122, 4 + wob * 0.6, -106);
  ctx.quadraticCurveTo(0, -101, -4 + wob * 0.6, -106);
  ctx.quadraticCurveTo(-9 + wob * 0.6, -122, wob * 0.6, -138);
  ctx.fill();
  ctx.restore();
}

// The whole backdrop. Kept dark and muted on purpose: the fighters are the
// bright things on screen, the stage must never fight them.
export function drawStage(ctx, time, ash) {
  // dusk sky
  const sky = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  sky.addColorStop(0, '#1b0f1e');
  sky.addColorStop(0.45, '#3d1620');
  sky.addColorStop(0.8, '#6e2a1c');
  sky.addColorStop(1, '#8a3a1a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, FLOOR_Y);

  // low sun ember on the horizon
  const sun = ctx.createRadialGradient(640, 560, 6, 640, 560, 190);
  sun.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
  sun.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(380, 320, 520, 340);

  // distant volcano, left, with a glowing crater
  ctx.fillStyle = '#241019';
  ctx.beginPath();
  ctx.moveTo(60, FLOOR_Y);
  ctx.lineTo(210, 250);
  ctx.lineTo(330, 250);
  ctx.lineTo(470, FLOOR_Y);
  ctx.closePath();
  ctx.fill();
  const crater = ctx.createRadialGradient(270, 252, 2, 270, 252, 46);
  crater.addColorStop(0, 'rgba(255, 120, 30, 0.9)');
  crater.addColorStop(1, 'rgba(255, 120, 30, 0)');
  ctx.fillStyle = crater;
  ctx.beginPath(); ctx.arc(270, 252, 46, 0, Math.PI * 2); ctx.fill();
  // lava flow down the volcano's flank: short, wide and wavy, pooling
  // halfway down the slope instead of running the whole face
  ctx.strokeStyle = 'rgba(255, 110, 25, 0.85)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(270, 258);
  ctx.quadraticCurveTo(292, 310, 276, 360);
  ctx.quadraticCurveTo(264, 400, 282, 430);
  ctx.stroke();
  const pool = ctx.createRadialGradient(282, 436, 2, 282, 436, 34);
  pool.addColorStop(0, 'rgba(255, 130, 30, 0.8)');
  pool.addColorStop(1, 'rgba(255, 130, 30, 0)');
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.arc(282, 436, 34, 0, Math.PI * 2); ctx.fill();

  // far ridge on the right
  ctx.fillStyle = '#2c1420';
  ctx.beginPath();
  ctx.moveTo(820, FLOOR_Y);
  ctx.lineTo(980, 420);
  ctx.lineTo(1060, 470);
  ctx.lineTo(1180, 380);
  ctx.lineTo(1280, 470);
  ctx.lineTo(1280, FLOOR_Y);
  ctx.closePath();
  ctx.fill();

  // lava river: a glowing band along the bottom edge, pulsing slowly
  const pulse = 0.55 + Math.sin(time * 0.002) * 0.12;
  const lava = ctx.createLinearGradient(0, 742, 0, 800);
  lava.addColorStop(0, `rgba(255, 90, 10, ${pulse})`);
  lava.addColorStop(1, 'rgba(180, 30, 0, 0.9)');
  ctx.fillStyle = lava;
  ctx.fillRect(0, 742, 1280, 58);
  // bright cracks in the lava
  ctx.strokeStyle = 'rgba(255, 200, 80, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x < 1280; x += 90) {
    const y = 762 + Math.sin(x * 0.021 + time * 0.001) * 8;
    ctx.moveTo(x, y);
    ctx.lineTo(x + 42, y + 6);
  }
  ctx.stroke();

  // rock floor
  const floor = ctx.createLinearGradient(0, FLOOR_Y, 0, 800);
  floor.addColorStop(0, '#4a3430');
  floor.addColorStop(0.25, '#33241f');
  floor.addColorStop(1, '#1c1210');
  ctx.fillStyle = floor;
  ctx.fillRect(0, FLOOR_Y, 1280, 800 - FLOOR_Y);
  // floor edge highlight so the fighters read as standing on something
  ctx.fillStyle = 'rgba(255, 140, 60, 0.25)';
  ctx.fillRect(0, FLOOR_Y, 1280, 3);
  // scattered stones
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  for (const [sx, sy, sr] of [[180, 700, 9], [420, 730, 12], [700, 712, 8], [960, 735, 11], [1140, 705, 9], [300, 760, 7], [850, 765, 10]]) {
    ctx.beginPath(); ctx.ellipse(sx, sy, sr, sr * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  }

  drawTorch(ctx, 120, time);
  drawTorch(ctx, 1160, time);

  if (ash) ash.draw(ctx);
}
