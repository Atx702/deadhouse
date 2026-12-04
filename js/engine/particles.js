// World-space particle system (blood, sparks, debris, smoke, fire, acid, ichor).
import { rand, rgba } from './math.js';

const KINDS = {
  blood:  { col: [150, 10, 12], g: -9, life: [0.4, 0.9], size: [0.03, 0.07], drag: 0.98 },
  gib:    { col: [90, 12, 14],  g: -9, life: [0.7, 1.3], size: [0.06, 0.14], drag: 0.99, square: true },
  spark:  { col: [255, 210, 120], g: -4, life: [0.1, 0.3], size: [0.015, 0.03], drag: 0.95, glow: true },
  debris: { col: [96, 70, 44],  g: -9, life: [0.6, 1.2], size: [0.04, 0.1], drag: 0.99, square: true },
  stone:  { col: [110, 108, 104], g: -9, life: [0.6, 1.2], size: [0.04, 0.1], drag: 0.99, square: true },
  smoke:  { col: [60, 58, 56],  g: 0.4, life: [0.8, 1.6], size: [0.2, 0.4], drag: 0.94, grow: 0.9, alpha: 0.45 },
  dust:   { col: [120, 110, 95], g: 0.1, life: [0.6, 1.2], size: [0.15, 0.3], drag: 0.92, grow: 0.6, alpha: 0.3 },
  fire:   { col: [255, 140, 40], g: 1.5, life: [0.3, 0.7], size: [0.08, 0.18], drag: 0.96, glow: true, shrink: true },
  ember:  { col: [255, 170, 60], g: 0.6, life: [0.8, 2.0], size: [0.012, 0.025], drag: 0.99, glow: true },
  acid:   { col: [140, 220, 40], g: -9, life: [0.4, 0.8], size: [0.03, 0.07], drag: 0.98, glow: true },
  ichor:  { col: [40, 10, 60],  g: -9, life: [0.5, 1.0], size: [0.03, 0.08], drag: 0.98 },
  ghost:  { col: [170, 200, 255], g: 0.5, life: [0.5, 1.2], size: [0.05, 0.12], drag: 0.95, glow: true, shrink: true },
  glass:  { col: [180, 210, 230], g: -9, life: [0.5, 1.0], size: [0.02, 0.05], drag: 0.99, square: true },
};

export class Particles {
  constructor() { this.list = []; }

  spawn(kind, x, y, z, count, opt = {}) {
    const k = KINDS[kind];
    const spd = opt.speed ?? 2.5;
    const dir = opt.dir; // optional [dx,dy,dz] bias
    for (let i = 0; i < count && this.list.length < 1400; i++) {
      let vx = rand(-1, 1) * spd, vy = rand(-0.3, 1) * spd, vz = rand(-1, 1) * spd;
      if (dir) { vx += dir[0] * spd; vy += dir[1] * spd; vz += dir[2] * spd; }
      const life = rand(k.life[0], k.life[1]);
      this.list.push({
        k, x, y, z, vx, vy, vz, life, max: life,
        size: rand(k.size[0], k.size[1]) * (opt.scale ?? 1),
        col: opt.col || k.col,
      });
    }
  }

  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.life -= dt;
      if (p.life <= 0) { L[i] = L[L.length - 1]; L.pop(); continue; }
      p.vy += p.k.g * dt;
      const d = Math.pow(p.k.drag, dt * 60);
      p.vx *= d; p.vy *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.01 && p.k.g < 0) { p.y = 0.01; p.vy *= -0.2; p.vx *= 0.5; p.vz *= 0.5; }
      if (p.k.grow) p.size += p.k.grow * dt;
    }
  }

  // Push draw items {depth, draw} into the queue for the renderer's painter pass.
  collect(r, queue) {
    for (const p of this.list) {
      const s = r.point(p.x, p.y, p.z);
      if (!s || s.z > 45) continue;
      queue.push({ depth: s.z, x: p.x, z: p.z, p, s, draw: drawParticle });
    }
  }

  clear() { this.list.length = 0; }
}

function drawParticle(ctx, item) {
  const { p, s } = item;
  const t = p.life / p.max;
  let size = p.size * s.s;
  if (p.k.shrink) size *= t;
  if (size < 0.6) size = 0.6;
  const a = (p.k.alpha ?? 1) * Math.min(1, t * 2);
  ctx.fillStyle = rgba(p.col, a);
  if (p.k.glow) ctx.globalCompositeOperation = 'lighter';
  if (p.k.square || size < 2.5) {
    ctx.fillRect(s.x - size / 2, s.y - size / 2, size, size);
  } else {
    ctx.beginPath(); ctx.arc(s.x, s.y, size / 2, 0, Math.PI * 2); ctx.fill();
  }
  if (p.k.glow) ctx.globalCompositeOperation = 'source-over';
}
